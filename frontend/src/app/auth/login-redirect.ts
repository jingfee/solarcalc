export const LOGIN_PATH = '/logga-in';

/** The query parameter holding the page to go back to after logging in. */
export const RETURN_PARAM = 'tillbaka';

/** What the login page is opened with, to come back to `url` afterwards. */
export const returnParams = (url: string) => (url === '/' ? {} : { [RETURN_PARAM]: url });
