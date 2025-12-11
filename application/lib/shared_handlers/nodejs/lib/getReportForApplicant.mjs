export const getReportForApplicant = async (applicantID, pool) => {
    // Get the company name
    const [applicantRows] = await pool.query(
        `SELECT name, skills FROM Applicants WHERE applicantID = ?`,
        [applicantID]
    );
    const applicantName = applicantRows[0]?.name || null;
    const applicantSkills = applicantRows[0]?.skills || null;

    // Get job statistics grouped by status
    const [offerStatsRows] = await pool.query(
        `SELECT 
            COUNT(offer) AS totalListingsCount,
            SUM(CASE WHEN offer = 'ACCEPTED' THEN 1 ELSE 0 END) AS acceptedListingsCount,
            SUM(CASE WHEN offer = 'REJECTED' THEN 1 ELSE 0 END) AS rejectedListingsCount,
            SUM(CASE WHEN offer = 'RESCINDED' THEN 1 ELSE 0 END) AS rescindedListingsCount
        FROM Applications
        WHERE applicantID = ?`,
        [applicantID]
    );
    const offerStats = offerStatsRows[0] || {};

    // Count applications for open jobs
    const [applicationRows] = await pool.query(
        `SELECT COUNT(*) AS applicationsCount
         FROM Applications
         WHERE applicantID = ?`,
        [applicantID]
    );
    const applicationsCount = applicationRows[0]?.applicationsCount || 0;
    
    return {
        applicantName: applicantName,
        applicantID: applicantID,
        applicantSkills: applicantSkills,
        applicationStats: {
            numberOfOffers: Number(offerStats.totalListingsCount) || 0,
            numberOfAcceptedOffers: Number(offerStats.acceptedListingsCount) || 0,
            numberOfRejectedOffers: Number(offerStats.rejectedListingsCount) || 0,
            numberOfRescindedOffers: Number(offerStats.rescindedListingsCount) || 0,
            numberOfApplications: Number(applicationsCount) || 0,
        },
    };
};