import mysql from 'mysql2/promise';

export const handler = async (event) => {
  var pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {
    // Get path parameters and rating
    const jobID = event.pathParameters?.jobId;
    const applicantID = event.pathParameters?.applicantId;
    const { rating } = JSON.parse(event.body || '{}');

    // Check if any are missing
    if (!jobID || !applicantID || !rating) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Job ID, Applicant ID, and rating are required" 
        })
      };
    }

    // Verify application exists
    const [applications] = await pool.query(
      'SELECT * FROM Applications WHERE jobID = ? AND applicantID = ?',
      [jobID, applicantID]
    );

    if (applications.length === 0) {
      return {
        statusCode: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Application not found" 
        })
      };
    }

    // Update rating
    await pool.query(
      'UPDATE Applications SET rating = ? WHERE jobID = ? AND applicantID = ?',
      [rating, jobID, applicantID]
    );

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        ...applications[0],
        rating,
        message: "Rating updated successfully"
      })
    };

  } catch (error) {
    console.error("An error occurred:", error);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ message: "Internal Server Error" })
    };
  } finally {
    if (pool) await pool.end();
  }
};