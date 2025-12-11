export const getReportForJob = async (isCompany, jobId, pool) => {
    // Construct the job report - get basic job information
    const jobQuery = `
        SELECT 
            j.jobID,
            j.name AS jobName,
            j.description,
            j.jobStatus,
            j.requiredSkills,
            j.companyID
        FROM Jobs j
        WHERE j.jobID = ?
    `;
    
    const [jobRows] = await pool.query(jobQuery, [jobId]);
    
    if (jobRows.length === 0) {
        throw new Error('Job not found');
    }
    
    const job = jobRows[0];
    
    // Get company name
    const companyQuery = `
        SELECT name AS companyName
        FROM Companies
        WHERE companyID = ?
    `;
    
    const [companyRows] = await pool.query(companyQuery, [job.companyID]);
    const companyName = companyRows.length > 0 ? companyRows[0].companyName : null;
    
    // Base job report for both company and applicant
    const jobReport = {
        jobName: job.jobName,
        jobDescription: job.description,
        companyName: companyName,
        jobStatus: job.jobStatus,
        requiredSkills: job.requiredSkills,
        jobId: job.jobID
    };

    // If it's a company, get the applicant stats too
    if (isCompany) {
        const statsQuery = `
            SELECT 
                COUNT(*) AS totalApplicants,
                SUM(CASE WHEN rating IS NULL OR rating = 'AWAITING RATING' THEN 1 ELSE 0 END) AS awaitingReview,
                SUM(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END) AS rated,
                SUM(CASE WHEN rating = 'WAIT' THEN 1 ELSE 0 END) AS waitCount,
                SUM(CASE WHEN rating = 'UNACCEPTABLE' THEN 1 ELSE 0 END) AS unacceptableCount,
                SUM(CASE WHEN rating = 'HIRABLE' THEN 1 ELSE 0 END) AS hirableCount,
                SUM(CASE WHEN offer IN ('OFFERED', 'ACCEPTED', 'REJECTED', 'RESCINDED') THEN 1 ELSE 0 END) AS offersSent,
                SUM(CASE WHEN offer = 'ACCEPTED' THEN 1 ELSE 0 END) AS numberHired
            FROM Applications
            WHERE jobID = ? AND withdrawn = 0
        `;
        
        const [statsRows] = await pool.query(statsQuery, [jobId]);
        const stats = statsRows[0];
        
        // If you're a company, you get the job report + applicant stats for the job
        return {
            ...jobReport,
            applicantStats: {
                totalApplicants: (stats.totalApplicants) || 0,
                awaitingReview: (stats.awaitingReview) || 0,
                ratings: stats.rated || 0,
                waitCount: (stats.waitCount) || 0,
                unacceptableCount: (stats.unacceptableCount) || 0,
                hirableCount: (stats.hirableCount) || 0,
                offersSent: (stats.offersSent) || 0,
                numberHired: (stats.numberHired) || 0
            }
        };
    } else {
        // If you're an applicant, you only get the job report (no stats)
        return {
            jobName: jobReport.jobName,
            jobDescription: jobReport.jobDescription,
            companyName: jobReport.companyName,
            requiredSkills: jobReport.requiredSkills
        };
    }
};