import mysql from 'mysql2/promise';

export const handler = async (event) => {

  var pool = mysql.createPool({
    host:     process.env.RDS_HOST,
    user:     process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
  });

  try {

    const jobID = event.pathParameters?.jobId;

    if (!jobID) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: "Job ID is required" })
      };
    }

    //Get the job's required skills
    const [jobRows] = await pool.query(
      `SELECT requiredSkills FROM Jobs WHERE jobID = ?`,
      [jobID]
    );

    if (jobRows.length === 0) {
      return {
        statusCode: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: "Job not found" })
      };
    }

    // Helper to clean skill strings (remove [], "", \)
    const cleanSkill = (s) => {
      if (!s) return '';
      return s.replace(/[\[\]"\\\\]/g, '').trim().toLowerCase();
    };

    const requiredSkillsString = jobRows[0].requiredSkills;
    
    // Parse job skills: split by comma, clean, and filter empty
    let requiredSkills = [];
    if (requiredSkillsString) {
        requiredSkills = requiredSkillsString
          .split(',')
          .map(cleanSkill)
          .filter(s => s.length > 0);
    }

    if (requiredSkills.length === 0) {
       return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ 
            jobID: jobID,
            message: "No required skills listed for this job.",
            applicantsWithRequiredSkills: 0
        })
      };
    }

    // Get all applicants for this job
    const [applicantRows] = await pool.query(`
      SELECT a.skills
      FROM Applications app
      JOIN Applicants a ON app.applicantID = a.applicantID
      WHERE app.jobID = ? AND app.withdrawn = 0
    `, [jobID]);

    // Count applicants who have ALL required skills
    let qualifiedCount = 0;

    // Iterate through each applicant
    applicantRows.forEach(applicant => {
        if (applicant.skills) {
            // Parse and clean applicant's skills
            const applicantSkills = applicant.skills
              .split(',')
              .map(cleanSkill);
            
            // Check if applicant has EVERY required skill
            const hasAllSkills = requiredSkills.every(reqSkill => 
                applicantSkills.includes(reqSkill)
            );

            if (hasAllSkills) {
                qualifiedCount++;
            }
        }
    });

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        jobID,
        totalApplicants: applicantRows.length,
        requiredSkills: requiredSkills, 
        applicantsWithRequiredSkills: qualifiedCount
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