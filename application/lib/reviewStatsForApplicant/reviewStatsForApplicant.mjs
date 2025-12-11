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
     // Extract applicantID from path parameters
    const applicantID = event.pathParameters?.applicantId;

    if (!applicantID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Applicant ID is missing or is invalid" 
        })
      };
    }

    // Call shared function to get applicant stats
    const applicantStats = await getReportForApplicant(applicantID, pool);

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        stats: applicantStats,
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