# HandPic API (Node.js + MySQL)

Express API with MySQL database matching the project ERD.

## Database (ERD)

- **User** (`user_id`, `username`, `password` required)
- **CapturedImage** (`image_id`, `user_id`, `image_data`, `timestamp`)
- **Session** (`session_id`, `user_id`, `date_created`)

Relationships:

- One User → Many Captured Images
- One User → Many Sessions

## 1. Create the MySQL database

Make sure MySQL is running, then run the schema file:

```bash
mysql -u root -p < database/schema.sql
```

Or open `database/schema.sql` in **MySQL Workbench** and execute it.

This creates the `school_db` database and all tables.

## 2. Configure the server

```bash
cd server
npm install
cp .env.example .env
```

Edit `.env` with your MySQL username and password:

```
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=school_db
```

## 3. Start the API

```bash
npm run dev
```

API URL: `http://localhost:3001`

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health + DB connection check |
| POST | `/api/users/register` | Create user |
| POST | `/api/users/login` | Login + create session |
| GET | `/api/users/:userId` | Get user |
| GET | `/api/sessions?user_id=` | List user sessions |
| POST | `/api/sessions` | Create session |
| GET | `/api/images?user_id=` | List user images (preview) |
| POST | `/api/images` | Save captured image |
| GET | `/api/images/:imageId` | Get full image |

## Run with frontend

Terminal 1:

```bash
cd server && npm run dev
```

Terminal 2:

```bash
cd HandPic && npm run dev
```
