import mysql from 'mysql2/promise';
import { getReportForApplicant } from '../opt/nodejs/lib/getReportForApplicant.mjs'

export const handler = async (event) => {

  // Specify credentials
  var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  })

  try{
    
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

    // Get page # and limit
    let page = parseInt(event.queryStringParameters?.page) || 1;
    let limit = parseInt(event.queryStringParameters?.limit) || 10;

    // Ensure we're not giving a negative number for page or limit
    page = Math.max(1, page);
    limit = Math.max(1, limit);

    // Query to get total count of non-withdrawn applicants for this job
    let countQuery = `
      SELECT COUNT(*) as total 
      FROM Applications app
      JOIN Applicants a ON app.applicantID = a.applicantID
      WHERE app.jobID = ? AND app.withdrawn = 0
    `;

    let [[{ total: totalApplicants }]] = await pool.query(countQuery, [jobID]);

    // Calculate total pages
    const totalPages = Math.ceil(totalApplicants / limit);
    if (page > totalPages && totalPages > 0) page = totalPages;

    const offset = (page - 1) * limit;

    // Query to get paginated applicants for this job
    let query = `
      SELECT a.*, app.rating, app.offer
      FROM Applications app
      JOIN Applicants a ON app.applicantID = a.applicantID
      WHERE app.jobID = ? AND app.withdrawn = 0
      ORDER BY a.name ASC
      LIMIT ? OFFSET ?
    `;

    let [paginatedApplicants] = await pool.query(query, [jobID, limit, offset]);

    // Create array of promises
    const reportPromises = paginatedApplicants.map(async (applicant) => {

      const { rating, offer } = applicant;

      const applicantReport = await getReportForApplicant(applicant.applicantID, pool);

      // Return a merged object
      return {
        ...applicantReport, 
        rating: rating || 'Awaiting Rating', 
        offer: offer || undefined 
      };
    });

    // Wait for all the promises in the array to resolve.
    const applicantsForJob = await Promise.all(reportPromises);

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        pagination: {
          currentPage: page,
          totalPages,
          totalApplicants,
        },
        applicantsForJob,
      }),
    };

  } catch (error) {
    console.error("An error occurred:", error);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ message: "Internal Server Error" })
    };
  } finally {
    if (pool) {
      await pool.end();
    }
  }
};