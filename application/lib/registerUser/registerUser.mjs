import { randomUUID } from 'crypto';
import mysql from 'mysql2/promise';


var pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE
});


export const handler = async (event) => {
  try {
    const { name, username, password, userType } = JSON.parse(event.body);
    const [dupes] = await pool.query(
      'SELECT username FROM Logins WHERE username = ?',
      [username]
    );
    if (dupes.length > 0) {
      return {
        statusCode: 400,
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ message: "Username already exists" })
      };
    }
    const userID = randomUUID();
    await pool.query(
      'INSERT INTO Logins (userID, username, password, type) VALUES (?, ?, ?, ?)',
      [userID, username, password, userType]
    );
    let query = ''
    if (userType == 'COMPANY') {
      query = 'INSERT INTO Companies (companyID, name) VALUES (?, ?)'
    } else {
      query = 'INSERT INTO Applicants (applicantID, name) VALUES (?, ?)'
    }
    await pool.query(query, [userID, name])
    let userObject = ""
    if (userType == 'COMPANY') {
      const [company] = await pool.query('SELECT * FROM Companies WHERE companyID = ?', [userID]);
      userObject = company[0];
    } else {
      const [applicant] = await pool.query('SELECT * FROM Applicants WHERE applicantID = ?', [userID]);
      userObject = applicant[0];
    }
    const responsePayload = {
      message: "User successfully registered.",
      user: userObject
    };
    return {
      statusCode: 200,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(responsePayload)
    };

  } catch (error) {
    console.error("An error occurred:", error);
    return {
      statusCode: 400,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ message: error.message || "Internal Server Error" })
    };
  }
};
