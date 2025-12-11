import mysql from 'mysql2/promise';
import { getReportForCompany } from '../opt/nodejs/lib/getReportForCompany.mjs'

export const handler = async (event) => {

  // Specify credentials
  var pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  })


  try {
    // Extract companyID from path parameters
    const companyID = event.pathParameters?.companyId;

    if (!companyID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
          error: "Company ID is missing or is invalid" 
        })
      };
    }

    // Call shared function to get company stats
    const companyStats = await getReportForCompany(companyID, pool);

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        stats: companyStats,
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