import { Router, type IRouter } from "express";
import healthRouter from "./health";
import profileRouter from "./profile";
import reviewsRouter from "./reviews";
import tripsRouter from "./trips";
import communityRouter from "./community";
import guideAiRouter from "./guideAI";
import storageRouter from "./storage";
import moderationRouter from "./moderation";
import metroRouter from "./metro";
import adminRouter from "./admin";
import feedbackRouter from "./feedback";
import analyticsRouter from "./analytics";
import adminAnalyticsRouter from "./adminAnalytics";
import adminContentRouter from "./adminContent";
import adminContentMediaRouter from "./adminContentMedia";
import adminRedirectsRouter from "./adminRedirects";

const router: IRouter = Router();

router.use(healthRouter);
router.use(profileRouter);
router.use(reviewsRouter);
router.use(tripsRouter);
router.use(communityRouter);
router.use(guideAiRouter);
router.use(storageRouter);
router.use(moderationRouter);
router.use(metroRouter);
router.use(adminRouter);
router.use(analyticsRouter);
router.use(adminAnalyticsRouter);
router.use(adminContentRouter);
router.use(adminContentMediaRouter);
router.use(adminRedirectsRouter);
router.use(feedbackRouter);

export default router;
