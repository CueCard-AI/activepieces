import { ActionContext, createAction, Property } from '@activepieces/pieces-framework';
import { googleCalendarCommon, googleCalendarAuth, getAccessToken, GoogleCalendarAuthValue } from '../common';
import { getCalendars } from '../common/helper';
import { freeBusyRaw } from '../standalone';
import dayjs from 'dayjs';


import { freeBusyActionOutputSchema } from '../output-schemas';
interface FreeBusyResponse {
  kind: 'calendar#freeBusy';
  timeMin: string;
  timeMax: string;
  calendars: {
    [calendarId: string]: {
      busy: {
        start: string;
        end: string;
      }[];
      errors?: {
        domain: string;
        reason: string;
      }[];
    };
  };
}

export const findFreeBusyProps = {
  calendar_ids: Property.MultiSelectDropdown({
    auth: googleCalendarAuth,
    displayName: 'Calendars',
    description: 'Calendars to check.',
    required: true,
    refreshers: [],
    options: async ({ auth }) => {
      if (!auth) {
        return {
          disabled: true,
          placeholder: 'Connect your Google account first',
          options: [],
        };
      }
      const authProp = auth as GoogleCalendarAuthValue;
      const calendars = await getCalendars(authProp);
      return {
        disabled: false,
        options: calendars.map((calendar) => {
          return {
            label: calendar.summary,
            value: calendar.id,
          };
        }),
      };
    },
  }),
  start_date: Property.DateTime({
    displayName: 'Start Time',
    description: 'The start of the time range to check.',
    required: true,
    width: 'half',
  }),
  end_date: Property.DateTime({
    displayName: 'End Time',
    description: 'The end of the time range to check.',
    required: true,
    width: 'half',
  }),
};

export async function runFindFreeBusy(
  context: ActionContext<typeof googleCalendarAuth, typeof findFreeBusyProps>
) {
  const { calendar_ids, start_date, end_date } = context.propsValue;
  const access_token = await getAccessToken(context.auth);

  return (await freeBusyRaw(
    access_token,
    calendar_ids as string[],
    dayjs(start_date).toISOString(),
    dayjs(end_date).toISOString()
  )) as FreeBusyResponse;
}

export const findFreeBusy = createAction({
  auth: googleCalendarAuth,
  name: 'google_calendar_find_busy_free_periods',
  classification: 'SEARCH',
  displayName: 'Find Busy/Free Periods in Calendar',
  description: 'Finds busy periods across calendars in a time range.',
  audience: 'human',
  aiMetadata: { description: 'Queries one or more calendars for their busy time blocks within a given start/end window, without exposing event details. Use to check availability or find open slots before scheduling a meeting. Requires the calendars to check and a time range. Read-only and idempotent.', idempotent: true },
  propertyGroups: [
    {
      key: 'calendars',
      display: 'section',
      label: 'Calendars',
      icon: 'calendar',
      props: ['calendar_ids'],
    },
    {
      key: 'time_range',
      display: 'section',
      label: 'Time range',
      icon: 'calendar',
      props: ['start_date', 'end_date'],
    },
  ],
  props: findFreeBusyProps,
  outputSchema: freeBusyActionOutputSchema,
  run: runFindFreeBusy,
});
