import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import eventsRouter from "./events";
import alertsRouter from "./alerts";
import incidentsRouter from "./incidents";
import assetsRouter from "./assets";
import threatIntelRouter from "./threat-intel";
import aiRouter from "./ai";
import responseRouter from "./response";
import reportsRouter from "./reports";
import usersRouter from "./users";
import settingsRouter from "./settings";
import attackSequencesRouter from "./attack-sequences";
import iotRouter from "./iot";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(dashboardRouter);
router.use(eventsRouter);
router.use(alertsRouter);
router.use(incidentsRouter);
router.use(attackSequencesRouter);
router.use(assetsRouter);
router.use(threatIntelRouter);
router.use(aiRouter);
router.use(responseRouter);
router.use(reportsRouter);
router.use(usersRouter);
router.use(settingsRouter);
router.use("/iot", iotRouter);

export default router;
