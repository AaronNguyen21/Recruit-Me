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

    // Get page # and limit
    let page = parseInt(event.queryStringParameters?.page) || 1;
    let limit = parseInt(event.queryStringParameters?.limit) || 10;

    // Ensure we're not giving a negative number for page or limit
    page = Math.max(1, page);
    limit = Math.max(1, limit);

    let query = 'SELECT * FROM Companies ORDER BY name ASC';

    let [companies] = await pool.query(query);

    // Calculate totals and pagination
    const totalCompanies = companies.length;
    const totalPages = Math.ceil(totalCompanies / limit);
    if (page > totalPages) page = totalPages || 1;

    const offset = (page - 1) * limit; // Calculate the starting index in companies list

    query = 'SELECT * FROM Companies ORDER BY name ASC LIMIT ? OFFSET ?';

    let [paginatedCompanies] = await pool.query(query, [limit, offset]);


    // Create array of promises
    const reportPromises = paginatedCompanies.map(company =>
      // Call shared function
      getReportForCompany(company.companyID, pool)
    );

    // Wait for all the promises in the array to resolve.
    const companiesReport = await Promise.all(reportPromises);

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        pagination: {
          currentPage: page,
          totalPages,
          totalCompanies,
        },
        companiesReport,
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