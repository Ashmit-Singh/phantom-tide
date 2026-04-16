import os
import torch
import torch.nn as nn
import numpy as np

class TrajectoryLSTM(nn.Module):
    def __init__(self, input_size=4, hidden_size=32, num_layers=2):
        super().__init__()
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True)
        self.fc = nn.Linear(hidden_size, 3)
        
    def forward(self, x):
        out, _ = self.lstm(x)
        out = self.fc(out[:, -1, :])
        return out

def train_lstm():
    print("Initializing LSTM Trajectory model...")
    model = TrajectoryLSTM()
    
    optimizer = torch.optim.Adam(model.parameters(), lr=0.01)
    criterion = nn.MSELoss()
    
    print("Training LSTM on synthetic tracks...")
    for epoch in range(10):
        # seq_length=5, features=4 (lat, lon, speed, heading)
        inputs = torch.randn(16, 5, 4)
        targets = torch.randn(16, 3) 
        
        optimizer.zero_grad()
        outputs = model(inputs)
        loss = criterion(outputs, targets)
        loss.backward()
        optimizer.step()
        
    os.makedirs('models', exist_ok=True)
    torch.save(model.state_dict(), 'models/lstm_trajectory.pt')
    print("Model saved to models/lstm_trajectory.pt")

if __name__ == '__main__':
    train_lstm()
