import { Router, type IRouter } from "express";
import { GetMetroLinesResponse, GetMetroTimetableResponse } from "@workspace/api-zod";
import { getMetroLines, getMetroTimetable } from "../lib/metroTimetable";

const router: IRouter = Router();

router.get("/metro/lines", async (req, res): Promise<void> => {
  try {
    const response = GetMetroLinesResponse.parse(await getMetroLines());
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.json(response);
  } catch (error) {
    req.log.error({ err: error }, "Could not load official Bangkok rail lines");
    res.status(502).json({ error: "Official Bangkok rail schedules are temporarily unavailable." });
  }
});

router.get("/metro/timetable", async (req, res): Promise<void> => {
  const { lineId, departureStationId, arrivalStationId, date } = req.query;
  const publicHolidayParam = req.query.publicHoliday;
  if (
    typeof lineId !== "string" ||
    typeof departureStationId !== "string" ||
    typeof arrivalStationId !== "string" ||
    typeof date !== "string" ||
    (publicHolidayParam !== undefined &&
      publicHolidayParam !== "true" &&
      publicHolidayParam !== "false")
  ) {
    res.status(400).json({ error: "Provide a line, two stations, and a valid service date." });
    return;
  }

  try {
    const response = GetMetroTimetableResponse.parse(await getMetroTimetable({
      lineId,
      departureStationId,
      arrivalStationId,
      date,
      publicHoliday: publicHolidayParam === "true",
    }));
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=180");
    res.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Official timetable request failed.";
    const isInputError = message.startsWith("Choose ");
    req.log.error({ err: error, lineId, departureStationId }, "Could not load official metro timetable");
    res.status(isInputError ? 400 : 502).json({
      error: isInputError ? message : "The official timetable source is temporarily unavailable.",
    });
  }
});

export default router;
