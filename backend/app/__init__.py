from flask import Flask, jsonify
from flask_cors import CORS
from flask_login import LoginManager
from flask_migrate import Migrate
from app.config.config import config
from app.models import db, User

login_manager = LoginManager()


@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))


@login_manager.unauthorized_handler
def unauthorized():
    return jsonify({'error': 'Authentication required'}), 401


def create_app(config_name='development'):
    """Application factory pattern"""
    app = Flask(__name__)

    # Load configuration
    app.config.from_object(config[config_name])

    # Initialize extensions
    db.init_app(app)
    Migrate(app, db)
    CORS(app, origins=app.config['CORS_ORIGINS'], supports_credentials=True)
    login_manager.init_app(app)
    login_manager.login_view = 'auth.login'

    # Register blueprints
    from app.routes import auth, master_data, receiving, cold_storage, packing, export, reports

    app.register_blueprint(auth.bp)
    app.register_blueprint(master_data.bp)
    app.register_blueprint(receiving.bp)
    app.register_blueprint(cold_storage.bp)
    app.register_blueprint(packing.bp)
    app.register_blueprint(export.bp)
    app.register_blueprint(reports.bp)

    # Create database tables (fallback; prefer 'flask db upgrade' for migrations)
    with app.app_context():
        db.create_all()

        # Initialize default data if needed
        from app.utils.init_data import initialize_default_data
        initialize_default_data()

    return app
