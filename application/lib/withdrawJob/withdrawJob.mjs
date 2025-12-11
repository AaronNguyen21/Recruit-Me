import mysql from 'mysql2/promise';

export const handler = async (event) => {
  const connection = await mysql.createConnection({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {
    // Get path parameters
    const applicantID = event.pathParameters.applicantId;
    const jobID = event.pathParameters.jobId;

    // Mark application as withdrawn
    await connection.query(
      'UPDATE Applications SET withdrawn = 1 WHERE applicantID = ? AND jobID = ?',
      [applicantID, jobID]
    );

    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'PATCH, OPTIONS'
      },
      body: JSON.stringify({
        success: true,
        applicantID,
        jobID,
        message: 'Application withdrawn successfully.'
      })
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'PATCH, OPTIONS'
      },
      body: JSON.stringify({
        success: false,
        message: 'Failed to withdraw application',
        error: error.message
      })
    };
  } finally {
    await connection.end();
  }
};