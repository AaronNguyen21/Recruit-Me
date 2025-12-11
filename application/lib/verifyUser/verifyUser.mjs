import mysql from 'mysql2/promise';
  var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });
export const handler = async (event) => {


  try {

    if (!event.body) {
      return { 
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ message: 'Request body is missing' }) 
      };
    }
    
    const { username, password } = JSON.parse(event.body);


    if (!username || !password) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ message: 'Username and password are required' })
      };
    }

    const [login] = await pool.query(
      'SELECT userID, type FROM Logins WHERE username = ? AND password = ?',
      [username, password]
    );

    if (login.length > 0) {
      const user = login[0];
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          message: 'Login successful',
          userID: user.userID,
          type: user.type
        })
      };
    } else {
      return {
        statusCode: 400, 
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ message: 'Invalid username or password' })
      };
    }

  } catch (error) {
    console.error("An error occurred during verification:", error);
    return {
      statusCode: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ message: 'Internal Server Error' })
    };
  } 
};