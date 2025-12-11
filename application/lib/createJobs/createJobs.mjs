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
    // Parse the request body
    const body = JSON.parse(event.body || '{}');
    const { name, description, companyID, requiredSkills } = body;

    // Validate required fields
    if (!name || !description || !companyID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Missing required fields: name, description, and companyID are required" 
        })
      };
    }

    // Verify that the company exists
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

    // Generate a new job ID
    const jobID = crypto.randomUUID();

    // Create the new job with INACTIVE status by default
    await pool.query(
      'INSERT INTO Jobs (jobID, name, description, companyID, jobStatus, requiredSkills) VALUES (?, ?, ?, ?, ?, ?)',
      [jobID, name, description, companyID, 'INACTIVE', JSON.stringify(requiredSkills || [])]
    );

    return {
      statusCode: 201,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        jobID: jobID,
        name: name,
        description: description,
        companyID: companyID,
        jobStatus: "INACTIVE",
        requiredSkills: requiredSkills || [],
        message: "Job created successfully. Job is currently INACTIVE and needs to be activated to accept applications."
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
