import mysql from 'mysql2/promise';

export const handler = async (event) => {
  // Specify credentials
  var pool = mysql.createPool({
    host:     process.env.RDS_HOST,
    user:     process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {
    // Extract jobID and applicantId from path parameters
    const { jobId, applicantId } = event.pathParameters || {};

    // Validate path parameters
    if (!jobId || !applicantId) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ message: "Job ID and Applicant ID are required in the path." })
      };
    }

    // Validate body
    if (!event.body) {
        return {
            statusCode: 400,
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ message: "Request body is missing." })
        };
    }

    const body = JSON.parse(event.body);
    
    // Per request, the parameter is named 'rating', but it contains an offer status
    const newOfferStatus = body.offer; 

    // Validate the new status
    const validStatuses = ['OFFERED', 'ACCEPTED', 'REJECTED', 'RESCINDED'];
    
    if (!newOfferStatus || !validStatuses.includes(newOfferStatus.toUpperCase())) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          message: "Invalid or missing 'offer' parameter in request body. It should contain one of the following offer statuses.",
          expectedOneOf: validStatuses
        })
      };
    }

    // Update the 'offer' column in the Applications table
    const query = `
      UPDATE Applications 
      SET offer = ? 
      WHERE jobID = ? AND applicantID = ?
    `;
    
    const [result] = await pool.query(query, [
      newOfferStatus.toUpperCase(), 
      jobId, 
      applicantId
    ]);

    // Check if any row was actually updated
    if (result.affectedRows === 0) {
      return {
        statusCode: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ message: "Application not found for this Job ID and Applicant ID. No records updated." })
      };
    }

    // Success response
    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ 
        message: "Offer status updated successfully.",
        jobID: jobId,
        applicantID: applicantId,
        newStatus: newOfferStatus.toUpperCase()
      })
    };

  } catch (error) {
    console.error("An error occurred:", error);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ message: "Internal Server Error", error: error.message })
    };
  } finally {
    if (pool) {
      await pool.end();
    }
  }
};