import numpy as np
import pandas as pd

def generate_synthetic_data(n_samples=5000):
    np.random.seed(42)
    
    # Normal data
    normal_lat = np.random.normal(loc=25.0, scale=5.0, size=n_samples)
    normal_lon = np.random.normal(loc=55.0, scale=10.0, size=n_samples)
    normal_speed = np.random.normal(loc=12.0, scale=2.0, size=n_samples)
    normal_heading = np.random.uniform(low=0, high=360, size=n_samples)
    normal_gap = np.random.exponential(scale=2, size=n_samples) # gap in minutes
    
    normal_df = pd.DataFrame({
        'lat': normal_lat,
        'lon': normal_lon,
        'speed': normal_speed,
        'heading': normal_heading,
        'gap_minutes': normal_gap,
        'label': 0
    })

    # Anomaly data (e.g. loitering + dark)
    n_anomalies = int(n_samples * 0.05)
    anom_lat = np.random.normal(loc=25.0, scale=5.0, size=n_anomalies)
    anom_lon = np.random.normal(loc=55.0, scale=10.0, size=n_anomalies)
    anom_speed = np.random.uniform(low=0, high=3, size=n_anomalies) 
    anom_heading = np.random.uniform(low=0, high=360, size=n_anomalies)
    anom_gap = np.random.uniform(low=60, high=600, size=n_anomalies) # 1 to 10 hours dark
    
    anom_df = pd.DataFrame({
        'lat': anom_lat,
        'lon': anom_lon,
        'speed': anom_speed,
        'heading': anom_heading,
        'gap_minutes': anom_gap,
        'label': 1
    })

    df = pd.concat([normal_df, anom_df]).sample(frac=1).reset_index(drop=True)
    return df
