import mysql from 'mysql2/promise';
import { getReportForJob } from '../opt/nodejs/lib/getReportForJob.mjs';

export const handler = async (event) => {
  // Create DB pool
  const pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE,
  });

  try {
    // Extract companyID from path parameters
    const companyID = event.pathParameters?.companyId;

    // Get page # and limit from query parameters
    let page = parseInt(event.queryStringParameters?.page) || 1;
    let limit = parseInt(event.queryStringParameters?.limit) || 10;

    // Ensure we're not giving a negative number for page or limit
    page = Math.max(1, page);
    limit = Math.max(1, limit);

    // Validate input
    if (!companyID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          error: "Company ID is required"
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
        statusCode: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          error: "Company not found."
        })
      };
    }

    // Get total count of jobs for this company
    const [countResult] = await pool.query(
      'SELECT COUNT(*) as total FROM Jobs WHERE companyID = ?',
      [companyID]
    );
    const totalJobs = countResult[0].total;

    // Calculate pagination
    const totalPages = Math.ceil(totalJobs / limit);
    if (page > totalPages && totalPages > 0) page = totalPages;

    const offset = (page - 1) * limit;

    // Get paginated jobs for this company
    const [jobs] = await pool.query(
      'SELECT jobID FROM Jobs WHERE companyID = ? LIMIT ? OFFSET ?',
      [companyID, limit, offset]
    );

    // Create array of promises to get reports for each job
    const reportPromises = jobs.map(job =>
      // Call shared function with isCompany=true
      getReportForJob(true, job.jobID, pool)
    );

    // Wait for all the promises in the array to resolve
    const jobsReport = await Promise.all(reportPromises);

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        companyId: companyID,
        jobs: jobsReport,
        pagination: {
          currentPage: page,
          totalPages: totalPages,
          totalJobs: totalJobs,
          jobsPerPage: limit
        }
      })
    };

  } catch (error) {
    console.error("An error occurred:", error);
    
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        error: "Internal Server Error",
        message: process.env.NODE_ENV === 'development' ? error.message : undefined
      })
    };
  } finally {
    if (pool) {
      await pool.end();
    }
  }
};