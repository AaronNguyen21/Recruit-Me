export const getReportForCompany = async (companyID, pool) => {
    // Get the company name
    const [companyRows] = await pool.query(
        `SELECT name FROM Companies WHERE companyID = ?`,
        [companyID]
    );
    const companyName = companyRows[0]?.name || null;

    // Get job statistics grouped by status
    const [jobStatsRows] = await pool.query(
        `SELECT 
            COUNT(*) AS totalListingsCount,
            SUM(CASE WHEN jobStatus = 'INACTIVE' THEN 1 ELSE 0 END) AS inactiveListingsCount,
            SUM(CASE WHEN jobStatus = 'OPEN' THEN 1 ELSE 0 END) AS activeListingsCount,
            SUM(CASE WHEN jobStatus = 'CLOSED' THEN 1 ELSE 0 END) AS closedListingsCount
        FROM Jobs
        WHERE companyID = ?`,
        [companyID]
    );
    const jobStats = jobStatsRows[0] || {};

    // Count applications for open jobs
    const [activeListingsApplicantRows] = await pool.query(
        `SELECT COUNT(*) AS activeListingsApplicantCount
         FROM Applications a
         JOIN Jobs j ON j.jobID = a.jobID
         WHERE j.companyID = ? AND j.jobStatus = 'OPEN'`,
        [companyID]
    );
    const { activeListingsApplicantCount } = activeListingsApplicantRows[0] || { activeListingsApplicantCount: 0 };

    // Count accepted offers for closed jobs
    const [closedListingsHiredRows] = await pool.query(
        `SELECT COUNT(*) AS closedListingsHiredCount
         FROM Applications a
         JOIN Jobs j ON j.jobID = a.jobID
         WHERE j.companyID = ? AND j.jobStatus = 'CLOSED' AND a.offer = 'ACCEPTED'`,
        [companyID]
    );
    const { closedListingsHiredCount } = closedListingsHiredRows[0] || { closedListingsHiredCount: 0 };

    
    return {
        companyName: companyName,
        companyID: companyID,
        jobStats: {
            numberOfJobs: jobStats.totalListingsCount || 0,
            numberOfInactiveJobs: jobStats.inactiveListingsCount || 0,
            numberOfActiveJobs: jobStats.activeListingsCount || 0,
            numberOfActiveJobApplications: activeListingsApplicantCount || 0,
            numberOfClosedJobs: jobStats.closedListingsCount || 0,
            numberOfClosedJobsHiredCount: closedListingsHiredCount || 0,
        },
    };
};
