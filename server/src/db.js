import mysql from "mysql2";

// Same style as your previous connection setup.
const Db = mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "handpic",
});

let isConnected = false;

export function connectDb() {
  if (isConnected) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    Db.connect((err) => {
      if (err) {
        console.error("MySQL connection failed:", err);
        reject(err);
      } else {
        isConnected = true;
        console.log("Connected to MySQL database");
        resolve();
      }
    });
  });
}

export async function testConnection() {
  await connectDb();
  await Db.promise().query("SELECT 1");
}

// Promise wrapper used by API routes (db.execute / db.query).
export default Db.promise();
