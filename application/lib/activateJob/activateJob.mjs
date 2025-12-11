import mysql from 'mysql2/promise';

export const handler = async (event) => {
  // Specify credentials
  var pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {
    // Extract jobID from path parameters
    const jobID = event.pathParameters?.jobId;

    if (!jobID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Job ID is required" 
        })
      };
    }

    // Check if job exists and get current status
    const [jobs] = await pool.query(
      'SELECT jobID, jobStatus FROM Jobs WHERE jobID = ?',
      [jobID]
    );

    if (jobs.length === 0) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Invalid job ID" 
        })
      };
    }

    const job = jobs[0];

    // Check if job is already active
    if (job.jobStatus === 'OPEN') {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: `${jobID} is already active` 
        })
      };
    }

    // Update job status to OPEN (works for both INACTIVE and CLOSED jobs)
    await pool.query(
      'UPDATE Jobs SET jobStatus = ? WHERE jobID = ?',
      ['OPEN', jobID]
    );

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        jobID: jobID,
        previousStatus: job.jobStatus,
        status: "OPEN",
        message: "Job has been successfully activated and is now accepting applications."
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