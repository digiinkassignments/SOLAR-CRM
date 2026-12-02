const surveyModel = require("../models/surveyModel");

// 1. Schedule Site Survey
const scheduleSurveyHandler = async (req, res) => {
  try {
    const { lead_id, assigned_engineer_id, scheduled_date, scheduled_time, site_notes } = req.body;

    if (!lead_id || !scheduled_date || !scheduled_time) {
      return res.status(400).json({
        success: false,
        message: "lead_id, scheduled_date, and scheduled_time are required.",
      });
    }

    if(![1,2,3,4].includes(Number(req.user.role_id)))return res.sendStatus(403);
    if(!await require('../models/leadModel').isLeadAccessibleByUser(lead_id,req.user.role_id,req.user.id,req.db))return res.sendStatus(404);
    if(!require('../services/field/definitions').validDate(scheduled_date))return res.status(400).json({success:false,message:'Enter a valid survey date.'});
    const [[engineer]]=await req.db.query("SELECT id, full_name, role_id FROM users WHERE id=? AND role_id=4 AND is_deleted=0 AND LOWER(status)='active'",[assigned_engineer_id]);
    if(!engineer)return res.status(400).json({success:false,message:'Choose an active Site Engineer.'});
    const existing=await surveyModel.getSurveyByLeadId(lead_id,req.db);
    if(existing?.status==='completed')return res.status(409).json({success:false,message:'Survey already completed. Assign a follow-up field task instead of overwriting the report.'});
    await require('../services/leadActivityTimeline').ensure(req.db);
    const [leadRows] = await req.db.query('SELECT * FROM leads WHERE id=? AND is_deleted=0',[lead_id]);
    const leadState = (await require('../services/leadStateSummary').load(req.db,leadRows)).get(Number(lead_id));
    if (['On Hold','Lost','Invalid'].includes(leadState?.status)) return res.status(409).json({message:'Reopen the lead before scheduling a survey.'});
    const rescheduling = existing?.status === 'scheduled';
    const rescheduleReason = String(req.body.reschedule_reason || '').trim();
    if (rescheduleReason.length>4000) return res.status(400).json({message:'Reason must be 4,000 characters or less.'});
    const exactTime=require('../services/surveyBooking').time(scheduled_time);
    if(!exactTime)return res.status(400).json({success:false,message:'Enter an exact survey time.'});
    require('../services/surveyBooking').location(req.body);
    const createdBy = req.user?.id || null;
    const survey = await surveyModel.scheduleSurvey(
      { ...req.body, lead_id, assigned_engineer_id, scheduled_date, scheduled_time:exactTime, site_notes },
      createdBy,
      req.db
    );
    try {
      const [[engineerName]] = await req.db.query('SELECT full_name FROM users WHERE id=?', [assigned_engineer_id]);
      await require('../services/leadActivityTimeline').record(req.db, {
        leadId: lead_id, eventType: rescheduling ? 'Survey Rescheduled' : 'Site Survey Scheduled', actorId: createdBy,
        oldValue: rescheduling ? `${existing.scheduled_date} ${existing.scheduled_time}` : null,
        newValue: `${scheduled_date} ${exactTime}`,
        text: `Site survey ${rescheduling ? 'rescheduled' : 'scheduled'} with ${engineerName?.full_name || 'site engineer'} on ${scheduled_date} at ${exactTime}.${rescheduling ? ` Reason: ${rescheduleReason}` : ''}`,
        relatedType: 'survey', relatedId: survey.id,
        metadata: { engineer_id: assigned_engineer_id, engineer_name: engineerName?.full_name || '', old_date: rescheduling ? existing.scheduled_date : null, old_time: rescheduling ? existing.scheduled_time : null, date: scheduled_date, time: exactTime, instructions: site_notes || null, reason: rescheduleReason || null },
      });
    } catch (activityError) { console.error('Survey activity log error:', activityError.message); }

    await require('../services/leadActivityEvents').safe(req.db,{key:'survey:notice:'+survey.id+':'+require('crypto').randomUUID(),leadId:lead_id,type:rescheduling?'Survey Rescheduled':'Site Survey Scheduled',actorId:createdBy,skipTimeline:true,relatedType:'survey',relatedId:survey.id,text:`Survey on ${scheduled_date} at ${exactTime}.${rescheduling ? ` Reason: ${rescheduleReason}` : ''}`,engineerIds:[assigned_engineer_id,rescheduling ? existing.assigned_engineer_id : null]});
    await require('../services/leadActivityEvents').drain(req.db,[lead_id]).catch(error=>console.error('Survey notification deferred:',error.code || error.name));

    return res.status(201).json({
      success: true,
      message: "Site survey scheduled successfully.",
      data: survey,
    });
  } catch (error) {
    console.error("scheduleSurveyHandler error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : "Failed to schedule site survey.",
      error: error.message,
    });
  }
};

// 2. Get Survey by Lead ID
const getSurveyByLeadHandler = async (req, res) => {
  try {
    const { leadId } = req.params;
    if (!leadId) {
      return res.status(400).json({
        success: false,
        message: "leadId parameter is required.",
      });
    }

    if(!await require('../models/leadModel').isLeadAccessibleByUser(leadId,req.user.role_id,req.user.id,req.db))return res.sendStatus(404);
    const survey = await surveyModel.getSurveyByLeadId(leadId, req.db);
    return res.status(200).json({
      success: true,
      message: "Survey data retrieved successfully.",
      data: survey,
    });
  } catch (error) {
    console.error("getSurveyByLeadHandler error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch survey details.",
      error: error.message,
    });
  }
};

// 3. Get All Surveys List
const getSurveysListHandler = async (req, res) => {
  try {
    const roleId = Number(req.user.role_id);
    const surveys = await surveyModel.getSurveysList({
      ...req.query,
      user_role_id: roleId,
      current_user_id: req.user.id,
      scope_user_id: [2, 3, 4].includes(roleId) ? req.user.id : null,
      is_engineer: roleId === 4,
      is_sales: roleId === 3,
    }, req.db);
    return res.status(200).json({
      success: true,
      message: "Site surveys fetched successfully.",
      data: surveys,
    });
  } catch (error) {
    console.error("getSurveysListHandler error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch site surveys list.",
      error: error.message,
    });
  }
};

// 4. Complete Survey Execution
const completeSurveyHandler = async (req, res) => {
  try {
    if(![1, 2, 3, 4].includes(Number(req.user.role_id))) return res.sendStatus(403);
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Survey id parameter is required.",
      });
    }

    const existing = await surveyModel.getSurveyById(id, req.db);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Site survey record not found.",
      });
    }

    if (Number(req.user.role_id) === 4) {
      if (Number(existing.assigned_engineer_id) !== Number(req.user.id)) return res.sendStatus(404);
    } else if (!await require('../models/leadModel').isLeadAccessibleByUser(existing.lead_id, req.user.role_id, req.user.id, req.db)) return res.sendStatus(404);
    const updatedSurvey = await surveyModel.completeSurvey(id, req.body, req.db, req.user.id);
    await require('../services/leadActivityEvents').drain(req.db,[existing.lead_id]);

    return res.status(200).json({
      success: true,
      message: updatedSurvey.project_id ? "Survey saved. Customer and project linked automatically." : "Site survey saved successfully.",
      data: updatedSurvey,
    });
  } catch (error) {
    console.error("completeSurveyHandler error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : "Failed to complete site survey.",
      error: error.message,
    });
  }
};

// 5. Photo Upload Handler
const uploadPhotosHandler = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No photo files uploaded.",
      });
    }

    const filePaths = req.files.map((file) => `/uploads/surveys/${file.filename}`);

    return res.status(200).json({
      success: true,
      message: "Survey photos uploaded successfully.",
      data: filePaths,
    });
  } catch (error) {
    console.error("uploadPhotosHandler error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload survey photos.",
      error: error.message,
    });
  }
};

// 6. Approve Survey & Convert to Project Handler
const approveSurveyToProjectHandler = async (req, res) => {
  try {
    const roleId = Number(req.user?.role_id);
    if (![1, 2, 4].includes(roleId)) return res.sendStatus(403);

    const { id, leadId } = req.params;
    const { notes, initialStage, assigned_to } = req.body || {};

    const survey = id ? await surveyModel.getSurveyById(id, req.db) : await surveyModel.getSurveyByLeadId(leadId, req.db);
    if (!survey) return res.sendStatus(404);
    if (roleId === 4 ? Number(survey.assigned_engineer_id) !== Number(req.user.id) : !await require('../models/leadModel').isLeadAccessibleByUser(survey.lead_id, roleId, req.user.id, req.db)) return res.sendStatus(404);
    const projectData = await surveyModel.approveSurveyAndCreateProject(
      {
        surveyId: id ? Number(id) : null,
        leadId: leadId ? Number(leadId) : null,
        approvedBy: req.user.id,
        notes,
        initialStage,
        assignedTo: assigned_to ? Number(assigned_to) : null,
      },
      req.db
    );

    return res.status(200).json({
      success: true,
      message: `Customer and Project ${projectData.project_number} linked successfully.`,
      data: projectData,
    });
  } catch (error) {
    console.error("approveSurveyToProjectHandler error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to approve survey and create project.",
    });
  }
};

module.exports = {
  scheduleSurveyHandler,
  getSurveyByLeadHandler,
  getSurveysListHandler,
  completeSurveyHandler,
  uploadPhotosHandler,
  approveSurveyToProjectHandler,
};
