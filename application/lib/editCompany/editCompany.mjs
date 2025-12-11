import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE
});

const badRequest = (message) => ({
  statusCode: 400,
  headers: { 'Access-Control-Allow-Origin': '*' },
  body: JSON.stringify({ error: message })
});

export const handler = async (event) => {
  try {
    const companyID = event.pathParameters?.companyId;
    if (!companyID) {
      return badRequest('Could not edit profile. Invalid company ID and/or updated fields given.');
    }

    const { companyName } = JSON.parse(event.body || '{}');
    if (!companyName) {
      return badRequest('Could not edit profile. Invalid company ID and/or updated fields given.');
    }

    const [existingCompanies] = await pool.query(
      'SELECT companyID, name FROM Companies WHERE companyID = ?',
      [companyID]
    );
    if (existingCompanies.length === 0) {
      return badRequest('Could not edit profile. Invalid company ID and/or updated fields given.');
    }

    await pool.query('UPDATE Companies SET name = ? WHERE companyID = ?', [companyName, companyID]);
    const [updatedCompanies] = await pool.query(
      'SELECT companyID, name FROM Companies WHERE companyID = ?',
      [companyID]
    );

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        companyId: updatedCompanies[0].companyID,
        companyName: updatedCompanies[0].name,
        message: 'Company name updated successfully.'
      })
    };
  } catch (error) {
    console.error('Failed to update company name:', error);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: 'Internal Server Error' })
    };
  }
};
