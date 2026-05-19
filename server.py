#!/usr/bin/env python3
import http.server
import socketserver
import json
import os
import urllib.parse
import uuid
import datetime
import hashlib

PORT = 8080
DATA_FILE = 'data.json'
SHARE_TOKENS = 'share_tokens.json'

def load_data():
    if not os.path.exists(DATA_FILE):
        return {'goals': [], 'records': []}
    with open(DATA_FILE, 'r', encoding='utf-8') as f:
        return json.load(f)

def save_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def load_share_tokens():
    if not os.path.exists(SHARE_TOKENS):
        return {}
    with open(SHARE_TOKENS, 'r', encoding='utf-8') as f:
        return json.load(f)

def save_share_tokens(tokens):
    with open(SHARE_TOKENS, 'w', encoding='utf-8') as f:
        json.dump(tokens, f, ensure_ascii=False, indent=2)

def generate_token():
    return hashlib.md5(str(uuid.uuid4()).encode()).hexdigest()[:16]

class RequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == '/':
            self.path = '/static/index.html'
            return super().do_GET()
        elif path.startswith('/static/'):
            return super().do_GET()
        elif path.startswith('/share/'):
            self.path = '/static/share.html'
            return super().do_GET()
        elif path == '/api/goals':
            data = load_data()
            self.send_json_response(200, data['goals'])
        elif path.startswith('/api/goals/'):
            goal_id = path.split('/')[-1]
            data = load_data()
            goal = next((g for g in data['goals'] if g['id'] == goal_id), None)
            if goal:
                records = [r for r in data['records'] if r['goal_id'] == goal_id]
                self.send_json_response(200, {'goal': goal, 'records': records})
            else:
                self.send_json_response(404, {'error': 'Goal not found'})
        elif path == '/api/records':
            data = load_data()
            self.send_json_response(200, data['records'])
        elif path == '/api/stats':
            self.handle_stats()
        elif path.startswith('/api/share/'):
            token = path.split('/')[-1]
            tokens = load_share_tokens()
            if token in tokens:
                goal_id = tokens[token]
                data = load_data()
                goal = next((g for g in data['goals'] if g['id'] == goal_id), None)
                if goal:
                    records = [r for r in data['records'] if r['goal_id'] == goal_id]
                    self.send_json_response(200, {'goal': goal, 'records': records, 'token': token})
                else:
                    self.send_json_response(404, {'error': 'Goal not found'})
            else:
                self.send_json_response(404, {'error': 'Invalid share token'})
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        data = json.loads(body) if body else {}

        if path == '/api/goals':
            self.create_goal(data)
        elif path == '/api/records':
            self.create_record(data)
        elif path.startswith('/api/goals/') and path.endswith('/resources'):
            goal_id = path.split('/')[-2]
            self.add_resource(goal_id, data)
        elif path.startswith('/api/share/'):
            goal_id = path.split('/')[-1]
            self.create_share(goal_id)
        else:
            self.send_response(404)
            self.end_headers()

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        data = json.loads(body) if body else {}

        if path.startswith('/api/goals/'):
            goal_id = path.split('/')[-1]
            self.update_goal(goal_id, data)
        else:
            self.send_response(404)
            self.end_headers()

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path.startswith('/api/goals/'):
            goal_id = path.split('/')[-1]
            self.delete_goal(goal_id)
        elif path.startswith('/api/records/'):
            record_id = path.split('/')[-1]
            self.delete_record(record_id)
        elif path.startswith('/api/goals/') and '/resources/' in path:
            parts = path.split('/')
            goal_id = parts[3]
            resource_id = parts[5]
            self.delete_resource(goal_id, resource_id)
        else:
            self.send_response(404)
            self.end_headers()

    def create_goal(self, data):
        store = load_data()
        goal = {
            'id': str(uuid.uuid4()),
            'name': data.get('name', ''),
            'description': data.get('description', ''),
            'deadline': data.get('deadline', ''),
            'total_hours': float(data.get('total_hours', 0)),
            'resources': [],
            'created_at': datetime.datetime.now().isoformat()
        }
        store['goals'].append(goal)
        save_data(store)
        self.send_json_response(201, goal)

    def update_goal(self, goal_id, data):
        store = load_data()
        for i, goal in enumerate(store['goals']):
            if goal['id'] == goal_id:
                goal['name'] = data.get('name', goal['name'])
                goal['description'] = data.get('description', goal['description'])
                goal['deadline'] = data.get('deadline', goal['deadline'])
                goal['total_hours'] = float(data.get('total_hours', goal['total_hours']))
                save_data(store)
                self.send_json_response(200, goal)
                return
        self.send_json_response(404, {'error': 'Goal not found'})

    def delete_goal(self, goal_id):
        store = load_data()
        store['goals'] = [g for g in store['goals'] if g['id'] != goal_id]
        store['records'] = [r for r in store['records'] if r['goal_id'] != goal_id]
        save_data(store)
        self.send_response(204)
        self.end_headers()

    def add_resource(self, goal_id, data):
        store = load_data()
        for goal in store['goals']:
            if goal['id'] == goal_id:
                resource = {
                    'id': str(uuid.uuid4()),
                    'name': data.get('name', ''),
                    'type': data.get('type', 'video'),
                    'total': float(data.get('total', 0)),
                    'url': data.get('url', '')
                }
                goal['resources'].append(resource)
                save_data(store)
                self.send_json_response(201, resource)
                return
        self.send_json_response(404, {'error': 'Goal not found'})

    def delete_resource(self, goal_id, resource_id):
        store = load_data()
        for goal in store['goals']:
            if goal['id'] == goal_id:
                goal['resources'] = [r for r in goal['resources'] if r['id'] != resource_id]
                store['records'] = [r for r in store['records'] if r.get('resource_id') != resource_id]
                save_data(store)
                self.send_response(204)
                self.end_headers()
                return
        self.send_json_response(404, {'error': 'Goal not found'})

    def create_record(self, data):
        store = load_data()
        record = {
            'id': str(uuid.uuid4()),
            'goal_id': data.get('goal_id', ''),
            'resource_id': data.get('resource_id', ''),
            'resource_name': data.get('resource_name', ''),
            'amount': float(data.get('amount', 0)),
            'notes': data.get('notes', ''),
            'date': data.get('date', datetime.datetime.now().strftime('%Y-%m-%d')),
            'created_at': datetime.datetime.now().isoformat()
        }
        store['records'].append(record)
        save_data(store)
        self.send_json_response(201, record)

    def delete_record(self, record_id):
        store = load_data()
        store['records'] = [r for r in store['records'] if r['id'] != record_id]
        save_data(store)
        self.send_response(204)
        self.end_headers()

    def create_share(self, goal_id):
        tokens = load_share_tokens()
        existing_token = next((t for t, gid in tokens.items() if gid == goal_id), None)
        if existing_token:
            self.send_json_response(200, {'token': existing_token})
            return
        token = generate_token()
        tokens[token] = goal_id
        save_share_tokens(tokens)
        self.send_json_response(201, {'token': token})

    def handle_stats(self):
        store = load_data()
        records = store['records']
        
        daily_hours_map = {}
        for record in records:
            date = record['date']
            if date not in daily_hours_map:
                daily_hours_map[date] = 0
            daily_hours_map[date] += record['amount']
        
        today = datetime.datetime.now().date()
        last_30_days = []
        for i in range(29, -1, -1):
            day = today - datetime.timedelta(days=i)
            date_str = day.strftime('%Y-%m-%d')
            last_30_days.append({
                'date': date_str,
                'hours': daily_hours_map.get(date_str, 0)
            })
        
        streak = self.calculate_streak(daily_hours_map)
        
        self.send_json_response(200, {
            'daily_hours': last_30_days,
            'daily_hours_map': daily_hours_map,
            'streak': streak,
            'total_records': len(records),
            'total_hours': sum(r['amount'] for r in records)
        })

    def calculate_streak(self, daily_hours):
        streak = 0
        today = datetime.datetime.now().date()
        current_date = today
        
        while True:
            date_str = current_date.strftime('%Y-%m-%d')
            if daily_hours.get(date_str, 0) > 0:
                streak += 1
                current_date -= datetime.timedelta(days=1)
            else:
                if current_date == today:
                    current_date -= datetime.timedelta(days=1)
                    continue
                break
        
        return streak

    def send_json_response(self, status, data):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))

    def log_message(self, format, *args):
        pass

def main():
    os.makedirs('static', exist_ok=True)
    with socketserver.TCPServer(("", PORT), RequestHandler) as httpd:
        print(f"服务器已启动: http://localhost:{PORT}")
        print(f"按 Ctrl+C 停止服务器")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务器已停止")
            httpd.shutdown()

if __name__ == '__main__':
    main()
