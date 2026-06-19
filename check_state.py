import requests
import json

def check_state():
    try:
        r = requests.get("http://localhost:8765/api/state")
        data = r.json()
        print(json.dumps(data["cameras"], indent=2))
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    check_state()
