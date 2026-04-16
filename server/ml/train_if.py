import os
import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import precision_recall_curve, f1_score
from synthetic_data import generate_synthetic_data

def train_isolation_forest():
    print("Generating synthetic data for Isolation Forest...")
    df = generate_synthetic_data(10000)
    features = df[['lat', 'lon', 'speed', 'heading', 'gap_minutes']]
    y_true = df['label']
    
    print("Training Isolation Forest model (contamination=0.05)...")
    clf = IsolationForest(n_estimators=100, contamination=0.05, random_state=42)
    clf.fit(features)
    
    # Calculate decision scores
    scores = clf.decision_function(features)
    y_scores = 1.0 / (1.0 + np.exp(scores)) # inverted sigmoid mapping
    
    # Find F1-optimal threshold mathematically
    precisions, recalls, thresholds = precision_recall_curve(y_true, y_scores)
    f1_scores = 2 * (precisions * recalls) / (precisions + recalls + 1e-10)
    optimal_idx = np.argmax(f1_scores)
    optimal_threshold = thresholds[optimal_idx] if optimal_idx < len(thresholds) else 0.65
    
    print(f"Optimal F1 Threshold Calculated: {optimal_threshold:.4f}")
    
    os.makedirs('models', exist_ok=True)
    joblib.dump(clf, 'models/isolation_forest.joblib')
    
    # Dump threshold for use in API
    with open('models/optimal_threshold.txt', 'w') as f:
        f.write(str(optimal_threshold))
        
    print("Model saved to models/isolation_forest.joblib")

if __name__ == '__main__':
    train_isolation_forest()
