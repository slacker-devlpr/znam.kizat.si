import { renderToString } from 'react-dom/server';
import { LandingPage } from './LandingPage.jsx';

export function renderLanding(route) {
  return renderToString(<LandingPage onAuth={() => {}} prerenderRoute={route} />);
}
