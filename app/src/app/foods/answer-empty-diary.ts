import { type HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of } from 'rxjs';

/**
 * Only for tests of the search that are about something else: answers what the page loads besides
 * it, with no frequent foods or saved meals and an empty diary.
 */
export const answerEmptyDiary: HttpInterceptorFn = (request, next) =>
  request.method === 'GET' && /^\/api\/(foods\/frequent$|saved-meals$|entries\?)/.test(request.url)
    ? of(new HttpResponse({ body: { foods: [], savedMeals: [], entries: [] } }))
    : next(request);
