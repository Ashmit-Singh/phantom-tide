import os
import joblib
import torch
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List

from train_lstm import TrajectoryLSTM

app = FastAPI(title="SENTINEL ML Engine")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IF_PATH = os.path.join(BASE_DIR, 'models', 'isolation_forest.joblib')
LSTM_PATH = os.path.join(BASE_DIR, 'models', 'lstm_trajectory.pt')
THRESH_PATH = os.path.join(BASE_DIR, 'models', 'optimal_threshold.txt')

clf = None
lstm_model = None
optimal_threshold = 0.65

@app.on_event("startup")
def load_models():
    global clf, lstm_model, optimal_threshold
    if os.path.exists(IF_PATH):
        clf = joblib.load(IF_PATH)
        print("Isolation Forest loaded.")
    
    if os.path.exists(THRESH_PATH):
        with open(THRESH_PATH, 'r') as f:
            optimal_threshold = float(f.read().strip())
        print(f"Loaded optimal threshold: {optimal_threshold}")
        
    if os.path.exists(LSTM_PATH):
        lstm_model = TrajectoryLSTM()
        lstm_model.load_state_dict(torch.load(LSTM_PATH))
        lstm_model.eval()
        print("LSTM loaded.")

class AnomalyRequest(BaseModel):
    lat: float
    lon: float
    speed: float
    heading: float
    gap_minutes: float

class TrajectoryRequest(BaseModel):
    history: List[List[float]] # List of [lat, lon, speed, heading]

@app.post("/api/ml/anomaly")
def predict_anomaly(req: AnomalyRequest):
    if not clf:
        return {"anomaly_score": optimal_threshold, "is_anomaly": False}
    
    features = np.array([[req.lat, req.lon, req.speed, req.heading, req.gap_minutes]])
    pred = clf.predict(features)[0]
    score = clf.decision_function(features)[0]
    normalized = 1.0 / (1.0 + np.exp(score))
    
    return {
        "is_anomaly": bool(normalized > optimal_threshold),
        "anomaly_score": float(normalized),
        "optimal_threshold": optimal_threshold
    }

@app.post("/api/ml/trajectory")
def predict_trajectory(req: TrajectoryRequest):
    if not lstm_model:
        return {"radial_dist_km": 15.0, "cov_matrix": [0,0]}
        
    seq = np.array(req.history[-5:])
    if len(seq) == 0:
        return {"radial_dist_km": 0.0, "cov_matrix": [0,0]}
        
    if len(seq) < 5:
        pad = np.zeros((5 - len(seq), 4))
        seq = np.vstack((pad, seq))
        
    t_seq = torch.FloatTensor(seq).unsqueeze(0)
    with torch.no_grad():
        out = lstm_model(t_seq)[0].numpy()
        
    return {
        "predicted_lat_drift": float(out[0]),
        "predicted_lon_drift": float(out[1]),
        "predicted_radius_std": float(abs(out[2]))
    }
