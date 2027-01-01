import React from 'react'
import ReactDOM from 'react-dom/client'
import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import Root from './routes/Root.jsx'
import List from './routes/List.jsx'
import Events from './routes/Events.jsx'
import Event from './routes/Event.jsx'
import Search from './routes/Search.jsx'
import Groups from './routes/Groups.jsx'
import Group from './routes/Group.jsx'
import Guide from './routes/Guide.jsx'
import Reports from './routes/Reports.jsx'
import Widgets from './routes/Widgets.jsx'
import { RECAP_YEAR, buildRecapPath } from './utils/recap'
import Recap from './routes/Recap.jsx'
import WidgetEvents from './routes/WidgetEvents.jsx'
import WidgetGroupEvents from './routes/WidgetGroupEvents.jsx'
import WidgetNextEvent from './routes/WidgetNextEvent.jsx'
import WidgetCalendar from './routes/WidgetCalendar.jsx'
import Slides from './routes/Slides.jsx'
import Card from './routes/Card.jsx'
import CardView from './routes/CardView.jsx'
import Cards from './routes/Cards.jsx'
import SyncPage from './routes/SyncPage.jsx'
import NotFound from './routes/NotFound.jsx'
import AppTheme from './theme.tsx'
import { colorModeManager } from './utils/colorMode'
import { reloadWhenClearedElsewhere } from './utils/clearDeviceData'
import { installOutboundLinkMetrics } from './utils/metrics'
import { ChakraProvider } from '@chakra-ui/react'


const router = createBrowserRouter([
  {
    path: "/",
    element: <Root />,
  },
  {
    path: "/guide",
    element: <Guide />,
  },
  {
    path: "/reports",
    element: <Reports />,
  },
  {
    path: "/widgets",
    element: <Widgets />,
  },
  {
    path: "/events",
    element: <Events />,
  },
  {
    path: "/events/:year",
    element: <List startYear={FIRST_EVENT_YEAR}/>,
  },
  {
    path: "/event/:eventKey",
    element: <Event />,
  },
  {
    path: "/recap",
    element: <Navigate to={buildRecapPath(RECAP_YEAR)} replace />,
  },
  {
    path: "/recap/:year",
    element: <Recap />,
  },
  {
    path: "/search",
    element: <Search />,
  },
  {
    path: "/groups",
    element: <Groups />,
  },
  {
    path: "/groups/:groupKey",
    element: <Group />,
  },
  {
    path: "/card",
    element: <Card />,
  },
  {
    path: "/card/:issuedOn/:code",
    element: <CardView />,
  },
  {
    path: "/sync",
    element: <SyncPage />,
  },
  {
    path: "/cards",
    element: <Cards />,
  },
  {
    path: "/slides",
    element: <Slides />,
  },
  {
    path: "/widget/events",
    element: <WidgetEvents />,
  },
  {
    path: "/widget/groups/:groupKey/events",
    element: <WidgetGroupEvents />,
  },
  {
    path: "/widget/groups/:groupKey/next-event",
    element: <WidgetNextEvent />,
  },
  {
    path: "/widget/calendar",
    element: <WidgetCalendar />,
  },
  {
    // どのページにも当てはまらない URL
    path: "*",
    element: <NotFound />,
  },
]);
import { FIRST_EVENT_YEAR } from './utils/site';

reloadWhenClearedElsewhere()

// ブログパーツはほかのサイトに埋め込まれ、本サイトの使われ方と混ざるので数えない(#158)
if (!location.pathname.startsWith('/widget/')) {
  installOutboundLinkMetrics()
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ChakraProvider theme={AppTheme} colorModeManager={colorModeManager}>
      <RouterProvider router={router} />
    </ChakraProvider>
  </React.StrictMode>,
)

if ('serviceWorker' in navigator && !location.pathname.startsWith('/widget/')) {
  window.addEventListener('load', async () => {
    await navigator.serviceWorker.register('/service-worker.js');
  });
}
