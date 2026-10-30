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
import authRouter from "./auth";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(profileRouter);
router.use(reviewsRouter);
router.use(tripsRouter);
router.use(communityRouter);
router.use(guideAiRouter);
router.use(storageRouter);
router.use(moderationRouter);
router.use(metroRouter);

export default router;
