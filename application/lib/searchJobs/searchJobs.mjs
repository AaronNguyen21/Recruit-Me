import mysql from 'mysql2/promise';

export const handler = async (event) => {
  var pool = mysql.createPool({
    host: process.env.RDS_HOST,
    user: process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {
    // Get query parameters
    const queryParams = event.queryStringParameters || {};
    const skill = queryParams.skill;
    const companyName = queryParams.companyName;
    const keyword = queryParams.keyword; // For general search
    const page = parseInt(queryParams.page) || 1;
    const limit = parseInt(queryParams.limit) || 10;
    const offset = (page - 1) * limit;

    // Validate pagination parameters
    if (page < 1 || limit < 1) {
      return {
        statusCode: 400,
        headers: { 
          'Access-Control-Allow-Origin': '*',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          error: "Could not search jobs. Invalid pagination parameters given." 
        })
      };
    }

    // Build the WHERE clause based on search criteria
    let whereConditions = ["j.jobStatus = 'OPEN'"];
    let queryValues = [];

    if (skill) {
      whereConditions.push("j.requiredSkills LIKE ?");
      queryValues.push(`%${skill}%`);
    }

    if (companyName) {
      whereConditions.push("c.name LIKE ?");
      queryValues.push(`%${companyName}%`);
    }

    if (keyword) {
      // Search in job name, description, company name, or skills
      whereConditions.push("(j.name LIKE ? OR j.description LIKE ? OR c.name LIKE ? OR j.requiredSkills LIKE ?)");
      queryValues.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }

    const whereClause = whereConditions.join(' AND ');

    // Get total count of matching jobs
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM Jobs j
      JOIN Companies c ON j.companyID = c.companyID
      WHERE ${whereClause}
    `;
    
    const [countResult] = await pool.query(countQuery, queryValues);
    const totalJobs = countResult[0].total;
    const totalPages = Math.ceil(totalJobs / limit);

    // Get paginated jobs
    const jobsQuery = `
      SELECT 
        j.jobID,
        j.name,
        j.description,
        c.name as companyName,
        j.requiredSkills
      FROM Jobs j
      JOIN Companies c ON j.companyID = c.companyID
      WHERE ${whereClause}
      ORDER BY j.jobID
      LIMIT ? OFFSET ?
    `;

    const [jobs] = await pool.query(jobsQuery, [...queryValues, limit, offset]);

    // Parse requiredSkills JSON for each job
    const formattedJobs = jobs.map(job => {
      let skills = [];
      try {
        // Try parsing as JSON first
        skills = JSON.parse(job.requiredSkills || '[]');
      } catch (e) {
        // If JSON parsing fails, treat as comma-separated string
        skills = job.requiredSkills ? job.requiredSkills.split(',').map(s => s.trim()) : [];
      }
      
      return {
        jobID: job.jobID,
        name: job.name,
        description: job.description,
        companyName: job.companyName,
        skills: skills
      };
    });

    return {
      statusCode: 200,
      headers: { 
        'Access-Control-Allow-Origin': '*',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        jobs: formattedJobs,
        pagination: {
          currentPage: page,
          totalPages: totalPages,
          totalJobs: totalJobs
        }
      })
    };

  } catch (error) {
    console.error("An error occurred:", error);
    return {
      statusCode: 500,
      headers: { 
        'Access-Control-Allow-Origin': '*',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ 
        error: "Internal Server Error",
        details: error.message
      })
    };
  } finally {
    if (pool) {
      await pool.end();
    }
  }
};
