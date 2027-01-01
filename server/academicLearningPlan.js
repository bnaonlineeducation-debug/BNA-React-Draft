import {createLearningPlanRepository} from './academicLearningPlanRepository.js';
import {registerAcademicLearningPlan} from './academicLearningPlanRoutes.js';

// Registration explicitly delegated to the integration owner; no side effects
// at import time and no provider, billing, student data or migration activation.
export function registerLearningPlanFeature(app,{queryDb,withTransaction,enabled=()=>false}){
 return registerAcademicLearningPlan(app,{repository:createLearningPlanRepository({queryDb,withTransaction}),enabled});
}
