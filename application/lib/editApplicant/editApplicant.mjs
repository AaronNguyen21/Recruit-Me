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
    // Extract applicantID from path parameters
    const applicantID = event.pathParameters?.applicantId;

    if (!applicantID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Applicant ID is required or invalid" 
        })
      };
    }

    // Parse the request body
    const body = JSON.parse(event.body || '{}');
    const {name, skills} = body;

    // Validate that at least one field is provided for update
    if (!name && !skills) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "At least one field must be provided for update: name/skills" 
        })
      };
    }

    // Check if applicant exists and get current details
    const [applicants] = await pool.query(
      'SELECT applicantID, name, skills FROM Applicants WHERE applicantID = ?',
      [applicantID]
    );

    if (applicants.length === 0) {
      return {
        statusCode: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: `Applicant with ID "${applicantID}" could not be found.` 
        })
      };
    }

    const existingApplicant = applicants[0];

    // Build the update query dynamically based on provided fields
    const updateFields = [];
    const updateValues = [];

    if (name !== undefined) {
      updateFields.push('name = ?');
      updateValues.push(name);
    }
    if (skills !== undefined) {
      updateFields.push('skills = ?');
      updateValues.push(JSON.stringify(skills));
    }

    // Add applicantID for the WHERE clause
    updateValues.push(applicantID);

    // Execute the update
    const updateQuery = `UPDATE Applicants SET ${updateFields.join(', ')} WHERE applicantID = ?`;
    await pool.query(updateQuery, updateValues);

    // Get the updated applicant details
    const [updatedApplicants] = await pool.query(
      'SELECT applicantID, name, skills FROM Applicants WHERE applicantID = ?',
      [applicantID]
    );

    const updatedApplicant = updatedApplicants[0];

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        applicantID: updatedApplicant.applicantID,
        name: updatedApplicant.name,
        skills: updatedApplicant.description,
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
