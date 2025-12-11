import mysql from 'mysql2/promise';
import { getReportForJob } from '../opt/nodejs/lib/getReportForJob.mjs';

export const handler = async (event) => {

  // Specify credentials
  var pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  })

  try {

    // Extract applicantID from path parameters
    const applicantID = event.pathParameters?.applicantId;

    if (!applicantID) {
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

    const query = "SELECT a.applicantID, a.jobID, a.rating, a.withdrawn, a.offer, j.name as jobName, j.description as jobDescription, j.requiredSkills as jobSkills, c.name as companyName, c.companyID FROM Applications a LEFT JOIN Jobs j ON a.jobID = j.jobID LEFT JOIN Companies c ON j.companyID = c.companyID WHERE a.applicantID = ? AND j.jobStatus = 'OPEN'";

    // Get paginated applications and total count from Applications table
    const [countResult, paginatedApplications] = await Promise.all([
      // Get the total count efficiently
      pool.query('SELECT COUNT(*) as total FROM Applications a LEFT JOIN Jobs j ON a.jobID = j.jobID WHERE a.applicantID = ? AND j.jobStatus = \'OPEN\'', [applicantID]),
      // Get only the paginated data
      //pool.query('SELECT * FROM Applications WHERE applicantID = ? LIMIT ? OFFSET ?', [applicantID, limit, (page - 1) * limit])
      pool.query(query, [applicantID]),
    ]);

    // Create array of promises to get reports for each job
    /*
    const reportPromises = paginatedApplications.map(application =>
      // Call shared function with isCompany=true
      getReportForJob(false, application.jobID, pool)
    );

    // Wait for all the promises in the array to resolve
    const jobsReport = await Promise.all(reportPromises);
    */

    const totalApplications = countResult[0][0].total;
    const totalPages = Math.ceil(totalApplications / limit);
    if (page > totalPages) page = totalPages || 1;

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        pagination: {
          currentPage: page,
          totalPages,
          totalApplications,
        },
        applications: paginatedApplications[0],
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