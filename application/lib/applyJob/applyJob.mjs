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
    // Extract jobID and applicantID from path parameters
    const jobID = event.pathParameters?.jobId;
    const applicantID = event.pathParameters?.applicantId;

    if (!jobID || !applicantID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Invalid job ID and/or applicant ID." 
        })
      };
    }

    // Verify that the job exists and is OPEN
    const [jobs] = await pool.query(
      'SELECT jobID, jobStatus FROM Jobs WHERE jobID = ?',
      [jobID]
    );

    if (jobs.length === 0) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Invalid job ID and/or applicant ID." 
        })
      };
    }

    const job = jobs[0];

    // Check if job is open
    if (job.jobStatus !== 'OPEN') {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: `Job is not accepting applications. Current status: ${job.jobStatus}` 
        })
      };
    }

    // Verify that the applicant exists
    const [applicants] = await pool.query(
      'SELECT applicantID FROM Applicants WHERE applicantID = ?',
      [applicantID]
    );

    if (applicants.length === 0) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Invalid job ID and/or applicant ID." 
        })
      };
    }

    // Check if application already exists
    const [existingApplications] = await pool.query(
      'SELECT * FROM Applications WHERE applicantID = ? AND jobID = ?',
      [applicantID, jobID]
    );

    if (existingApplications.length > 0) {
      const existingApp = existingApplications[0];
      
      // If application was withdrawn, allow re-application by un-withdrawing
      if (existingApp.withdrawn === 1) {
        // Check if the application was rejected - rejected apps cannot be re-applied
        if (existingApp.rating === 'REJECTED') {
          return {
            statusCode: 400,
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ 
              error: "Cannot re-apply to a rejected application." 
            })
          };
        }
        
        // Un-withdraw the application (re-apply)
        await pool.query(
          'UPDATE Applications SET withdrawn = 0 WHERE applicantID = ? AND jobID = ?',
          [applicantID, jobID]
        );
        
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({
            jobId: jobID,
            application: {
              offer: existingApp.offer,
              withdrawn: false
            },
            message: "Application re-submitted successfully."
          })
        };
      }
      
      // Application exists and is not withdrawn - duplicate
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Application already exists for this job." 
        })
      };
    }

    // Create new application with UNRATED status, no offer, and not withdrawn
    await pool.query(
      'INSERT INTO Applications (applicantID, jobID, rating, withdrawn, offer) VALUES (?, ?, ?, ?, ?)',
      [applicantID, jobID, 'UNRATED', false, null]
    );

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        jobId: jobID,
        application: {
          offer: null,
          withdrawn: false
        },
        message: "Application submitted successfully."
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