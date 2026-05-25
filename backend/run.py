"""
Blueberry Traceability System - Backend Server (PostgreSQL)
Run this file to start the Flask server
"""

import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

from app import create_app

# Get configuration from environment (default: development)
config_name = os.environ.get('FLASK_ENV', 'development')

# Create Flask app
app = create_app(config_name)

if __name__ == '__main__':
    # Mask database credentials in log output
    db_uri = app.config['SQLALCHEMY_DATABASE_URI']
    if '@' in db_uri:
        db_display = db_uri.split('@')[-1]
    else:
        db_display = 'configured'

    print("=" * 60)
    print("Blueberry Traceability System - Backend Server (PostgreSQL)")
    print("=" * 60)
    print(f"Environment: {config_name}")
    print(f"Database: {db_display}")
    print("=" * 60)
    print("\nStarting server...")
    print("Press CTRL+C to quit\n")

    server_type = os.environ.get('SERVER_TYPE', 'flask')

    if server_type == 'waitress':
        from waitress import serve
        print("Running with Waitress (production mode) on http://0.0.0.0:5000")
        serve(app, host='0.0.0.0', port=5000)
    else:
        app.run(
            host='0.0.0.0',
            port=5000,
            debug=(config_name == 'development'),
            use_reloader=False
        )
