import urllib.request
import urllib.error
import sys
import json

def check_url(url, name, expected_status=200):
    try:
        print(f"Checking {name} at {url}...")
        with urllib.request.urlopen(url) as response:
            if response.status == expected_status:
                print(f"✅ {name} is UP (Status: {response.status})")
                return True
            else:
                print(f"❌ {name} returned unexpected status: {response.status}")
                return False
    except urllib.error.HTTPError as e:
        if e.code == expected_status:
             print(f"✅ {name} is UP (Expected Status: {e.code})")
             return True
        print(f"❌ {name} returned HTTP error: {e.code}")
        return False
    except Exception as e:
        print(f"❌ {name} is DOWN. Error: {e}")
        return False

def check_post(url, name, expected_status=401):
    try:
        print(f"Checking {name} (POST) at {url}...")
        req = urllib.request.Request(url, data=json.dumps({}).encode('utf-8'), headers={'Content-Type': 'application/json'}, method='POST')
        with urllib.request.urlopen(req) as response:
            # Should not happen for 401 usually, unless it succeeds unexpectedly
             print(f"⚠️ {name} returned 200 OK (Unexpected for this test, but service is UP)")
             return True
    except urllib.error.HTTPError as e:
        if e.code == expected_status:
             print(f"✅ {name} is UP and correctly protecting the endpoint (Status: {e.code})")
             return True
        if e.code == 500:
             print(f"⚠️ {name} returned 500, but is reachable.")
             return True
        print(f"❌ {name} returned unexpected HTTP error: {e.code}")
        return False
    except Exception as e:
        print(f"❌ {name} is DOWN. Error: {e}")
        return False

def main():
    auth_ok = check_url("http://localhost:3000/", "Auth Server Frontend")
    campaign_ok = check_post("http://localhost:5000/api/campaign", "Campaign API")

    if auth_ok and campaign_ok:
        print("\n✅ All systems are operational.")
    else:
        print("\n❌ Some systems are not responding correctly.")
        sys.exit(1)

if __name__ == "__main__":
    main()
