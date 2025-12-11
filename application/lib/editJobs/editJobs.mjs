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

    // Parse the request body
    const body = JSON.parse(event.body || '{}');
    const { name, description, companyID, requiredSkills} = body;

    // Validate that at least one field is provided for update
    if (!name && !description && !companyID && !requiredSkills) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "At least one field must be provided for update: name, description, or requiredSkills" 
        })
      };
    }

    // Check if job exists and get current job details
    const [jobs] = await pool.query(
      'SELECT jobID, name, description, companyID, jobStatus, requiredSkills FROM Jobs WHERE jobID = ?',
      [jobID]
    );

    if (jobs.length === 0) {
      return {
        statusCode: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: `Job with ID "${jobID}" could not be found.` 
        })
      };
    }

    const existingJob = jobs[0];

    // If companyID is provided in the update, verify the company exists
    if (companyID && companyID !== existingJob.companyID) {
      const [companies] = await pool.query(
        'SELECT companyID FROM Companies WHERE companyID = ?',
        [companyID]
      );

      if (companies.length === 0) {
        return {
          statusCode: 400,
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ 
            error: "Invalid company ID. Company does not exist." 
          })
        };
      }
    }

    // Build the update query dynamically based on provided fields
    const updateFields = [];
    const updateValues = [];

    if (name !== undefined) {
      updateFields.push('name = ?');
      updateValues.push(name);
    }
    if (description !== undefined) {
      updateFields.push('description = ?');
      updateValues.push(description);
    }
    if (requiredSkills !== undefined) {
      updateFields.push('requiredSkills = ?');
      updateValues.push(JSON.stringify(requiredSkills));
    }

    // Add jobID for the WHERE clause
    updateValues.push(jobID);

    // Execute the update
    const updateQuery = `UPDATE Jobs SET ${updateFields.join(', ')} WHERE jobID = ?`;
    await pool.query(updateQuery, updateValues);

    // Get the updated job details
    const [updatedJobs] = await pool.query(
      'SELECT jobID, name, description, companyID, jobStatus, requiredSkills FROM Jobs WHERE jobID = ?',
      [jobID]
    );

    const updatedJob = updatedJobs[0];

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        jobID: updatedJob.jobID,
        name: updatedJob.name,
        description: updatedJob.description,
        companyID: updatedJob.companyID,
        jobStatus: updatedJob.jobStatus,
        requiredSkills: JSON.parse(updatedJob.requiredSkills || '[]'),
        message: `Success: Job "${updatedJob.name}" has been updated.`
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
