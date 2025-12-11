import mysql from 'mysql2/promise';

export const handler = async (event) => {
  // Create DB pool
  const pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {
    // Extract job ID and company ID (if applicable)
    const jobID = event.pathParameters?.jobId;

    if (!jobID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          error: "Invalid job ID."
        })
      };
    }

    // Verify that the job exists and belongs to the company
    const [jobs] = await pool.query(
      'SELECT jobID, jobStatus, companyID FROM Jobs WHERE jobID = ?',
      [jobID]
    );

    if (jobs.length === 0) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          error: "Job not found"
        })
      };
    }

    const job = jobs[0];

    // Check if the job is already closed
    if (job.jobStatus === 'CLOSED') {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          error: "Job is already closed."
        })
      };
    }

    // Update the job status to CLOSED
    await pool.query(
      'UPDATE Jobs SET jobStatus = ? WHERE jobID = ?',
      ['CLOSED', jobID]
    );

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        jobId: jobID,
        status: 'CLOSED',
        message: "Job closed successfully."
      })
    };

  } catch (error) {
    console.error("An error occurred:", error);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        message: "Internal Server Error"
      })
    };
  } finally {
    if (pool) {
      await pool.end();
    }
  }
};