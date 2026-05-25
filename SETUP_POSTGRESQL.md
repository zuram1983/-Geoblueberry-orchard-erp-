# PostgreSQL Setup Guide - Blueberry Traceability System

Complete guide to set up the Blueberry Traceability System with PostgreSQL on Windows.

---

## Step 1: Install PostgreSQL

### Download
1. Go to: https://www.postgresql.org/windows/
2. Click **"Download the installer"** (EnterpriseDB)
3. Download the latest **PostgreSQL 16** (or newer) for Windows x86-64

### Install
1. Run the downloaded installer
2. **Set a superuser password** (for the `postgres` user) - **write this down!**
3. Keep the default port: **5432**
4. During component selection, ensure these are checked:
   - PostgreSQL Server
   - pgAdmin 4
   - Command Line Tools
5. Complete the installation
6. **Skip** Stack Builder when prompted (not needed)

### Add PostgreSQL to System PATH
1. Open **Windows Settings** > Search "Environment Variables"
2. Click **"Edit the system environment variables"**
3. Click **"Environment Variables"** button
4. Under **System variables**, find and select **Path**, click **Edit**
5. Click **New** and add: `C:\Program Files\PostgreSQL\16\bin`
   - (Adjust `16` to your installed version number)
6. Click **OK** on all dialogs
7. **Close and reopen** any terminal windows for PATH to take effect

### Verify Installation
Open a new Command Prompt and run:
```
psql --version
```
You should see something like: `psql (PostgreSQL) 16.x`

---

## Step 2: Create Database and User

### Option A: Using Command Line (psql)

Open Command Prompt and run:

```sql
psql -U postgres
```
Enter the superuser password you set during installation. Then run:

```sql
-- Create a dedicated user for the application
CREATE USER blueberry_user WITH PASSWORD 'blueberry_pass';

-- Create the database
CREATE DATABASE blueberry_traceability OWNER blueberry_user;

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE blueberry_traceability TO blueberry_user;

-- Connect to the new database
\c blueberry_traceability

-- Grant schema privileges
GRANT ALL ON SCHEMA public TO blueberry_user;

-- Exit psql
\q
```

### Option B: Using pgAdmin 4

1. Open **pgAdmin 4** from Start Menu
2. Connect to your local PostgreSQL server (enter your superuser password)
3. Right-click **Login/Group Roles** > **Create** > **Login/Group Role**
   - Name: `blueberry_user`
   - Definition tab: Password: `blueberry_pass`
   - Privileges tab: Enable "Can login"
4. Right-click **Databases** > **Create** > **Database**
   - Database: `blueberry_traceability`
   - Owner: `blueberry_user`

### Verify Database Connection
```
psql -U blueberry_user -d blueberry_traceability -h localhost
```
Enter `blueberry_pass` when prompted. If you get a database prompt, it works. Type `\q` to exit.

---

## Step 3: Configure the Application

### Edit the .env file

Navigate to `C:\Users\Zura\Desktop\blueberry-traceability-pg\backend\`

Open `.env` in a text editor and update the `DATABASE_URL` with your actual password:

```
DATABASE_URL=postgresql://blueberry_user:blueberry_pass@localhost:5432/blueberry_traceability
```

If you used a different username/password in Step 2, update accordingly.

### Generate a Secret Key (Optional - one is pre-generated)

To generate a new secret key, run:
```
python -c "import secrets; print(secrets.token_hex(32))"
```
Paste the output into the `SECRET_KEY=` line in `.env`.

---

## Step 4: Set Up Python Backend

Open a terminal and run:

```bash
cd C:\Users\Zura\Desktop\blueberry-traceability-pg\backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

---

## Step 5: Set Up Frontend

Open another terminal and run:

```bash
cd C:\Users\Zura\Desktop\blueberry-traceability-pg\frontend

# Install dependencies
npm install
```

---

## Step 6: First Run

### Start the Backend
```bash
cd C:\Users\Zura\Desktop\blueberry-traceability-pg\backend
venv\Scripts\python.exe run.py
```

**IMPORTANT:** On the first run, the system will:
1. Create all database tables in PostgreSQL
2. Create a default admin user with a **randomly generated password**
3. Print the password to the console

**Example output:**
```
============================================================
[OK] Default admin user created
  Username: admin
  Password: kR7mN2xP9qW4jL8v
  >>> SAVE THIS PASSWORD! It will not be shown again. <<<
============================================================
```

**Copy and save this password immediately!** It will only be displayed once.

### Start the Frontend
In a separate terminal:
```bash
cd C:\Users\Zura\Desktop\blueberry-traceability-pg\frontend
npm run dev
```

### Open the Application
- Open browser: http://localhost:3000
- Login with: `admin` and the password from the console output

### Or Use the Launcher
Simply double-click `START.bat` in the project root folder. Check the Backend terminal window for the admin password on first run.

---

## Step 7: Verify Everything Works

1. Login with admin credentials
2. Go to **Master Data** - verify 9 combination codes are present
3. Go to **Receiving** - create a test pallet
4. Go to **Cold Storage** - transfer the pallet
5. Go to **Reports** - verify data appears

---

## Troubleshooting

### "psycopg2" / "pg_config" errors during pip install
- Ensure PostgreSQL bin directory is in your PATH
- Try: `pip install psycopg2-binary` (should already be in requirements.txt)

### "FATAL: password authentication failed"
- Double-check the username and password in `.env`
- Verify the user was created: `psql -U postgres -c "\du"`

### "FATAL: database does not exist"
- Create the database: `psql -U postgres -c "CREATE DATABASE blueberry_traceability OWNER blueberry_user;"`

### "Connection refused" on port 5432
- Check PostgreSQL service is running:
  - Open **Services** (Win+R > `services.msc`)
  - Find **postgresql-x64-16** (or similar)
  - Ensure it's **Running**. If not, right-click > Start

### Backend starts but frontend can't connect
- Ensure both servers are running (backend on 5000, frontend on 3000)
- Check CORS_ORIGINS in `.env` includes `http://localhost:3000`

### "Permission denied" on database operations
- Connect as postgres superuser and grant permissions:
  ```sql
  psql -U postgres -d blueberry_traceability
  GRANT ALL ON SCHEMA public TO blueberry_user;
  GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO blueberry_user;
  GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO blueberry_user;
  ```

---

## Production Deployment Notes

For production use, update `.env`:

```
FLASK_ENV=production
SERVER_TYPE=waitress
SECRET_KEY=<strong-random-key>
DATABASE_URL=postgresql://user:strong_password@host:5432/blueberry_traceability
CORS_ORIGINS=https://your-domain.com
```

Additional recommendations:
- Use HTTPS (via nginx reverse proxy)
- Set up automated PostgreSQL backups
- Use strong, unique passwords
- Consider connection pooling with PgBouncer for high traffic
- Build the frontend (`npm run build`) and serve static files via nginx
