import * as cdk from 'aws-cdk-lib'
import * as rds from 'aws-cdk-lib/aws-rds'
import { Construct } from 'constructs'
import * as apigw from "aws-cdk-lib/aws-apigateway"
import * as lambda from "aws-cdk-lib/aws-lambda"
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs'
import * as path from 'node:path'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import { Duration } from 'aws-cdk-lib'

export class ApplicationStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props)

    // these are the IDs that I extracted from my AWS account. You will need to replace them with your own values.
    const vpc = ec2.Vpc.fromVpcAttributes(this, 'VPC', {
      vpcId: 'TEST',                                                            // Replace with your VPC ID
      availabilityZones: ['TEST', 'TEST', 'TEST'],                    // Replace with your AZs
      privateSubnetIds: ['TEST', 'TEST', 'TEST'],            // Replace with your private subnet IDs
    })

    const securityGroup = ec2.SecurityGroup.fromSecurityGroupId(this, 'SG', 'TEST', {   // Find your security group
      mutable: false
    })

    // NOTE: You First have to add RDS_USER and RDS_PASSWORD to 
    // your environment variables for your account. Same with RDS_DATABASE and RDS_HOST
    const rdsUser = process.env.RDS_USER!
    const rdsPassword = process.env.RDS_PASSWORD!
    const rdsDatabase = process.env.RDS_DATABASE!
    const rdsHost = process.env.RDS_HOST!

    // generic default handler for any API function that doesn't get its own Lambda method
    const default_fn = new lambdaNodejs.NodejsFunction(this, 'LambdaDefaultFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'default.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, 'default')),
      vpc: vpc,                                                             // Reference the VPC defined above
      securityGroups: [securityGroup],                                      // Associate the security group
      timeout: Duration.seconds(3),                                         // Example timeout, adjust as needed
    })

    const api_endpoint = new apigw.LambdaRestApi(this, `TEST`, {
      handler: default_fn,
      restApiName: 'TEST',
      proxy: false,
      defaultCorsPreflightOptions: {                                        // Optional BUT very helpful: Add CORS configuration
        allowOrigins: apigw.Cors.ALL_ORIGINS,
        allowMethods: apigw.Cors.ALL_METHODS,
      },
    })

    /* Entry resources /admin/ - /jobs/ - /applicants/ - /companies/ */
    const adminResource = api_endpoint.root.addResource('admin')
    const companiesResource = api_endpoint.root.addResource('companies')
    const applicantsResource = api_endpoint.root.addResource('applicants')
    const jobsResource = api_endpoint.root.addResource('jobs')
    const registerResource = api_endpoint.root.addResource('register')
    const loginResource = api_endpoint.root.addResource('login')

    /* Register/Login Resources */

    /* Shared resources */
    
    // Job ID Path Parameter - /jobs/{jobId}/
    const jobIdResource = jobsResource.addResource('{jobId}'); 

    // Applicant ID Path Parameter - /applicants/{applicantId}/
    const applicantsApplicantIdResource = applicantsResource.addResource('{applicantId}');

    // Company ID Path Parameter - /companies/{companyId}/
    const companiesCompanyIdResource = companiesResource.addResource('{companyId}');

    // https://github.com/aws/aws-cdk/blob/main/packages/aws-cdk-lib/aws-apigateway/README.md
    const integration_parameters = {
      proxy: true,
      passthroughBehavior: apigw.PassthroughBehavior.WHEN_NO_MATCH,

      integrationResponses: [
        {
          // Successful response from the Lambda function, no filter defined
          statusCode: '200',
          responseTemplates: {
            'application/json': '$input.json(\'$\')',       // should just pass JSON through untouched
          },
          responseParameters: {
            'method.response.header.Content-Type': "'application/json'",
            'method.response.header.Access-Control-Allow-Origin': "'*'",
            'method.response.header.Access-Control-Allow-Credentials': "'true'"
          },
        },
        {
          // For errors, we check if the error message is not empty, get the error data
          selectionPattern: '(\n|.)+',
          statusCode: "400",
          responseTemplates: {
            'application/json': JSON.stringify({ state: 'error', message: "$util.escapeJavaScript($input.path('$.errorMessage'))" })
          },
          responseParameters: {
            'method.response.header.Content-Type': "'application/json'",
            'method.response.header.Access-Control-Allow-Origin': "'*'",
            'method.response.header.Access-Control-Allow-Credentials': "'true'"
          },
        }
      ]
    }

    const response_parameters = {
      methodResponses: [
        {
          // Successful response from the integration
          statusCode: '200',
          // Define what parameters are allowed or not
          responseParameters: {
            'method.response.header.Content-Type': true,
            'method.response.header.Access-Control-Allow-Origin': true,
            'method.response.header.Access-Control-Allow-Credentials': true
          },

        },
        {
          // Same thing for the error responses
          statusCode: '400',
          responseParameters: {
            'method.response.header.Content-Type': true,
            'method.response.header.Access-Control-Allow-Origin': true,
            'method.response.header.Access-Control-Allow-Credentials': true
          },
        }
      ]
    }

    function create_lambda(
      stack: cdk.Stack,
      id: string,
      options?: { layers?: lambda.ILayerVersion[] }
    ) {
      return new lambdaNodejs.NodejsFunction(stack, `${id}Function`, {
        runtime: lambda.Runtime.NODEJS_22_X,
        handler: `${id}.handler`,
        code: lambda.Code.fromAsset(path.join(__dirname, id)),
        vpc: vpc,
        environment: {
          RDS_USER: process.env.RDS_USER!,
          RDS_PASSWORD: process.env.RDS_PASSWORD!,
          RDS_DATABASE: process.env.RDS_DATABASE!,
          RDS_HOST: process.env.RDS_HOST!
        },
        securityGroups: [securityGroup],
        timeout: Duration.seconds(3),
        layers: options?.layers,
      });
    }

    /* Shared functions lambda layer*/
    const sharedLogicLayer = new lambda.LayerVersion(this, 'SharedLogicLayer', {
      // The path is relative to your project's root directory
      code: lambda.Code.fromAsset(path.join(__dirname, './shared_handlers')),
      compatibleRuntimes: [lambda.Runtime.NODEJS_22_X],
      description: 'A shared layer for report logic',
    });

    /* Register/Login Lambda Function */

    // Register/Login
    const registerUser_fn = create_lambda(this, 'registerUser', {});
    const verifyUser_fn = create_lambda(this, 'verifyUser', {});

    // Add POST methods
    registerResource.addMethod('POST', new apigw.LambdaIntegration(registerUser_fn, integration_parameters), response_parameters) // /register/
    loginResource.addMethod('POST', new apigw.LambdaIntegration(verifyUser_fn, integration_parameters), response_parameters) // /login/

    /* Admin Lambda Functions */
    const reportCompaniesResource = adminResource.addResource('companies')
    const reportApplicantsResource = adminResource.addResource('applicants')

    // Report Companies [page]
    const reportCompanies_fn = create_lambda(this, 'reportCompanies', {
      layers: [sharedLogicLayer]
    });

    // Add a GET method to the '/admin/companies' resource
    reportCompaniesResource.addMethod('GET', new apigw.LambdaIntegration(reportCompanies_fn, integration_parameters), response_parameters)

    // Report Applicants [page]
    const reportApplicants_fn = create_lambda(this, 'reportApplicants', {
      layers: [sharedLogicLayer]
    });

    // Add a GET method to the '/admin/applicants' resource
    reportApplicantsResource.addMethod('GET', new apigw.LambdaIntegration(reportApplicants_fn, integration_parameters), response_parameters)

    /* Applicants Lambda Functions */

    // Review Profile - Stats
    const applicantStatsResource = applicantsApplicantIdResource.addResource('stats');
    const reviewStatsForApplicant_fn = create_lambda(this,'reviewStatsForApplicant', {
      layers: [sharedLogicLayer]
    });
    applicantStatsResource.addMethod('GET', new apigw.LambdaIntegration(reviewStatsForApplicant_fn, integration_parameters), response_parameters)

    // Review Profile - Applications [page]
    const applicantAppsResource = applicantsApplicantIdResource.addResource('applications');
    const reviewAppsForApplicant_fn = create_lambda(this,'reviewAppsForApplicant', {
      layers: [sharedLogicLayer]
    });
    applicantAppsResource.addMethod('GET', new apigw.LambdaIntegration(reviewAppsForApplicant_fn, integration_parameters), response_parameters)
    
    // Review Profile - Offers [page]
    const applicantOffersResource = applicantsApplicantIdResource.addResource('offers');
    const reviewOffersForApplicant_fn = create_lambda(this,'reviewOffersForApplicant', {
      layers: [sharedLogicLayer]
    });
    applicantOffersResource.addMethod('GET', new apigw.LambdaIntegration(reviewOffersForApplicant_fn, integration_parameters), response_parameters)

    // Edit profile
    const editApplicant_fn = create_lambda(this, 'editApplicant');
    applicantsApplicantIdResource.addMethod('PATCH', new apigw.LambdaIntegration(editApplicant_fn, integration_parameters), response_parameters) // PATCH /applicants/{applicantID}/

    // Apply to Job
    const applicantsResourceForJob = jobIdResource.addResource('applicants'); // /jobs/{jobID}/applicants
    const applicantIdResource = applicantsResourceForJob.addResource('{applicantId}'); // /jobs/{jobID}/applicants/{applicantID}/
    const applyJobResource = applicantIdResource.addResource('applyJob'); // /jobs/{jobID}/applicants/{applicantID}/applyJob
    
    const applyJob_fn = create_lambda(this, 'applyJob');
    
    applyJobResource.addMethod('POST', new apigw.LambdaIntegration(applyJob_fn, integration_parameters), response_parameters)

    // Withdraw Application
    const withdrawJobResource = applicantIdResource.addResource('withdrawJob'); // /jobs/{jobID}/applicants/{applicantID}/withdrawJob
    const withdrawJob_fn = create_lambda(this, 'withdrawJob')
    withdrawJobResource.addMethod('PATCH', new apigw.LambdaIntegration(withdrawJob_fn, integration_parameters), response_parameters)

    /* Company Lambda Functions */

    // Review Profile - Stats
    const companyStatsResource = companiesCompanyIdResource.addResource('stats');
    const reviewStatsForCompany_fn = create_lambda(this,'reviewStatsForCompany', {
      layers: [sharedLogicLayer]
    });
    companyStatsResource.addMethod('GET', new apigw.LambdaIntegration(reviewStatsForCompany_fn, integration_parameters), response_parameters)

    // Report Jobs for Company [page] (Admin AND Company - Review Profile - Listings)
    const reportJobsResource = companiesCompanyIdResource.addResource('jobs'); // /companies/{companyId}/jobs resource
    const reportJobsforCompany_fn = create_lambda(this, 'reportJobsForCompany', {
      layers: [sharedLogicLayer]
    });

    // Add a GET method to the /companies/{companyId}/jobs resource
    reportJobsResource.addMethod('GET', new apigw.LambdaIntegration(reportJobsforCompany_fn, integration_parameters), response_parameters)

    // Create Job
    const createJobs_fn = create_lambda(this, 'createJobs');
    jobsResource.addMethod('POST', new apigw.LambdaIntegration(createJobs_fn, integration_parameters), response_parameters)

    // Search Jobs
    const searchJobsResource = jobsResource.addResource('searchJobs'); // /jobs/searchJobs
    const searchJobs_fn = create_lambda(this, 'searchJobs');
    searchJobsResource.addMethod('GET', new apigw.LambdaIntegration(searchJobs_fn, integration_parameters), response_parameters)

    // Edit Job
    const editJobs_fn = create_lambda(this, 'editJobs');
    jobIdResource.addMethod('PATCH', new apigw.LambdaIntegration(editJobs_fn, integration_parameters), response_parameters)

    // Activate Job
    const activateResource = jobIdResource.addResource('activate'); // /jobs/{jobID}/activate
    const activateJob_fn = create_lambda(this, 'activateJob');
    activateResource.addMethod('PATCH', new apigw.LambdaIntegration(activateJob_fn, integration_parameters), response_parameters)

    // Close Job
    const closeResource = jobIdResource.addResource('close'); // /jobs/{jobID}/close
    const closeJob_fn = create_lambda(this, 'closeJob');
    closeResource.addMethod('PATCH', new apigw.LambdaIntegration(closeJob_fn, integration_parameters), response_parameters)

    // Review applicants for job [page] 
    const reviewApplicantsForJob_fn = create_lambda(this, 'reviewApplicantsForJob', {
      layers: [sharedLogicLayer]
    }); 
    applicantsResourceForJob.addMethod('GET', new apigw.LambdaIntegration(reviewApplicantsForJob_fn, integration_parameters), response_parameters) // /jobs/{jobID}/applicants

    // Rate Applicant for job
    const rateApplicantForJob_fn = create_lambda(this, 'rateApplicantForJob');
    const rateJobResource = applicantIdResource.addResource('rate'); // /jobs/{jobID}/applicants/{applicantID}/rate
    rateJobResource.addMethod('PATCH', new apigw.LambdaIntegration(rateApplicantForJob_fn, integration_parameters), response_parameters);

    // Edit Offer for application
    const editOffer_fn = create_lambda(this, 'editOffer');
    const editOfferResource = applicantIdResource.addResource('offer'); // /jobs/{jobID}/applicants/{applicantID}/offer
    editOfferResource.addMethod('PATCH', new apigw.LambdaIntegration(editOffer_fn,integration_parameters),response_parameters);

    // Edit Company
    const editCompany_fn = create_lambda(this, 'editCompany'); 
    companiesCompanyIdResource.addMethod('PATCH', new apigw.LambdaIntegration(editCompany_fn, integration_parameters),response_parameters);

    // Report Skills for Job
    const reportSkills = jobIdResource.addResource('skills'); // /jobs/{jobID}/skills
    const reportSkills_fn = create_lambda(this, 'reportSkills');
    reportSkills.addMethod('GET', new apigw.LambdaIntegration(reportSkills_fn, integration_parameters), response_parameters)
  }

  
}