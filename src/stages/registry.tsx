import type { ComponentType } from "react";
import { BackAlley } from "./levels/BackAlley";
import { Briefing } from "./levels/Briefing";
import { Construction } from "./levels/Construction";
import { FinalDelivery } from "./levels/FinalDelivery";
import { LoadingDock } from "./levels/LoadingDock";
import { Rooftop } from "./levels/Rooftop";
import { ServicePassage } from "./levels/ServicePassage";
import { Staircase } from "./levels/Staircase";
import { StorageMaze } from "./levels/StorageMaze";
import { Street } from "./levels/Street";
import { Unfinished } from "./levels/Unfinished";
import { Warehouse } from "./levels/Warehouse";

/**
 * The geometry of each stage, by index into STAGES (see ./meta). Every stage
 * listed here is built at once, end to end (see ./world): the whole delivery,
 * from the site office to the client's window.
 */
export const STAGE_LEVELS: (ComponentType | null)[] = [
  Briefing,
  Warehouse,
  LoadingDock,
  StorageMaze,
  Staircase,
  BackAlley,
  Street,
  ServicePassage,
  Construction,
  Unfinished,
  Rooftop,
  FinalDelivery,
];
