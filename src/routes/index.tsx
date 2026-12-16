import { useEffect } from "react";
import { BrowserRouter as Router, Redirect, Route, Switch } from "react-router-dom";
import { useKeycloak } from "@react-keycloak/web";
import HomePage from "../pages/Home";
import { PrivateRoute } from "./utils";
import { withStyles } from "@material-ui/core/styles";
import PropTypes from "prop-types";
import Groups from "../pages/Groups";
import { StyledEngineProvider } from "@mui/styled-engine-sc";
import { create } from "jss";
import DataSpace from "../pages/DataSpace";
import { NOTFOUND } from "../pages/404";
import { RotatingLines } from "react-loader-spinner";
import { Grid } from "@material-ui/core";
import Devices from "../pages/devices/ListDevices";
import Datastreams from "../pages/Datastream";
import Location from "../pages/Location";
import useTheme from "../hooks/useTheme";
import { ThemeProvider } from "styled-components/macro";
import StylesProvider from "@mui/styles/StylesProvider";
import jssPreset from "@mui/styles/jssPreset";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import createTheme from "../hooks/createTheme";
import DashboardPage from "../pages/DashboardPage";
import Impressum from "../pages/impressum";
import Register from "../pages/Register";
import StepperStore from "../pages/Stepper";
import ListClients from "../pages/ListClients";
import StoreDevice from "../pages/devices/StoreDevice";
import ListSensors from "../pages/sensors/ListSensors";
import StoreSensor from "../pages/sensors/StoreSensor";
import ListLocations from "../pages/location/ListLocation";
import StoreLocation from "../pages/location/StoreLocation";
import ListDatastream from "../pages/datastreams/ListDatastream";
import ListObservationProperty from "../pages/observation_property/ListObservationProperty";
import StoreObservationProerties from "../pages/observation_property/StoreObservationProerties";
import StoreDatastream from "../pages/datastreams/StoreDatastream";
import ListObservations from "../pages/observations/ListLocation";
import FrostEntities from "../pages/QuickDataEntry";
import FrostTraining from "../pages/training/Frost";
import GrafanaTraining from "../pages/training/Grafana";
import NodeRedTraining from "../pages/training/Node Red";
import Contact from "../pages/Contact";
import WebAppTraining from "../pages/training/WebApp";
import Details from "../pages/details";
import Reports from "../pages/Reports";
import DeviceReport from "../pages/reports/DeviceReport";
import ObservedPropertyReport from "../pages/reports/ObservedPropertyReport";
import DeviceGroupReport from "../pages/reports/DeviceGroupReport";
import ListDatastreamPerDevice from "../pages/devices/ListDatastreamPerDevice";
import Observations from "../pages/devices/Observations";
import ReactGA from "react-ga4";
import ListLogBook from "../pages/logBooks/ListLogBooks";
import ListAuditTrail from "../pages/audit_trails/ListAuditTrail";


const styles = {
  container: {
    height: "100%",
    width: "100%",
    fontFamily: "Helvetica",
    margin: "0px",
    padding: "0px",
  },
};
// @ts-ignore
const jss = create({
  ...jssPreset(),
  insertionPoint: document.getElementById("jss-insertion-point")!,
});

const AppRouter = (props: any) => {
  const { initialized } = useKeycloak();

  const { classes } = props;
  const { theme } = useTheme();

  if (process.env.REACT_APP_GOOGLE_ANALYTICS_ID) {
    ReactGA.initialize(process.env.REACT_APP_GOOGLE_ANALYTICS_ID);
  }

  if (!initialized) {
    return (
      <Grid container justify="center" alignItems="center">
        <RotatingLines
          strokeColor="grey"
          strokeWidth="5"
          animationDuration="0.75"
          width="96"
          visible={true}
        />
      </Grid>
    );
  }

  return (
    // @ts-ignore */}
    <StylesProvider jss={jss}>
      <StyledEngineProvider injectFirst>
        <MuiThemeProvider theme={createTheme(theme)}>
          <ThemeProvider theme={createTheme(theme)}>
            <div className={classes.container}>
              <Router>
                <Switch>
                  <Route exact path="/" component={HomePage} />
                  <Route exact path="/register" component={Register} />

                  <PrivateRoute
                    exact
                    path="/dashboard"
                    component={ListClients}
                  />
                  <Route exact path="/impressum" component={Impressum} />
                  <Redirect exact from="/reports" to="/reports/logs" />
                  <PrivateRoute exact path="/reports/logs" component={Reports} />
                  <PrivateRoute exact path="/reports/device" component={DeviceReport} />
                  <PrivateRoute
                    exact
                    path="/reports/observed_property"
                    component={ObservedPropertyReport}
                  />
                  <PrivateRoute
                    exact
                    path="/reports/device_group"
                    component={DeviceGroupReport}
                  />
                  <PrivateRoute exact path="/details" component={Details} />
                  <PrivateRoute
                    exact
                    path="/dashboard/:group_id"
                    component={DashboardPage}
                  />
                  <PrivateRoute
                    exact
                    path="/data-spaces/:group_id"
                    component={DataSpace}
                  />
                  <PrivateRoute
                    exact
                    path="/stepper"
                    component={StepperStore}
                  />
                  <PrivateRoute exact path="/groups" component={Groups} />
                  <PrivateRoute
                    exact
                    path="/frost_entities"
                    component={FrostEntities}
                  />
                  {/* Devices */}
                  <PrivateRoute exact path="/devices" component={Devices} />
                  <PrivateRoute
                    exact
                    path="/devices/:id/datastreams"
                    component={ListDatastreamPerDevice}
                  />{" "}
                  <PrivateRoute
                    exact
                    path="/devices/:device_id/datastreams/:id/observations"
                    component={Observations}
                  />
                  <PrivateRoute
                    exact
                    path="/datastreams/:id/observations"
                    component={Observations}
                  />
                  <PrivateRoute
                    exact
                    path="/devices/store"
                    component={StoreDevice}
                  />{" "}
                  {/* Location */}
                  <PrivateRoute
                    exact
                    path="/locations"
                    component={ListLocations}
                  />
                  <PrivateRoute
                    exact
                    path="/locations/store"
                    component={StoreLocation}
                  />



                  <PrivateRoute
                    exact
                    path="/locations/:id"
                    component={Location}
                  />
                  {/* Sensors */}
                  <PrivateRoute exact path="/sensors" component={ListSensors} />
                  <PrivateRoute
                    exact
                    path="/sensors/store"
                    component={StoreSensor}
                  />
                  {/* Observation Properties */}
                  <PrivateRoute
                    exact
                    path="/observation_properties"
                    component={ListObservationProperty}
                  />{" "}
                  <PrivateRoute
                    exact
                    path="/observation_properties/store"
                    component={StoreObservationProerties}
                  />
                  {/* DataStreams */}
                  <PrivateRoute
                    exact
                    path="/datastreams"
                    component={ListDatastream}
                  />{" "}
                  <PrivateRoute
                    exact
                    path="/datastreams/store"
                    component={StoreDatastream}
                  />
                  <PrivateRoute
                    exact
                    path="/datastreams/:id"
                    component={Datastreams}
                  />
                  {/* Observations */}
                  <PrivateRoute
                    exact
                    path="/observations"
                    component={ListObservations}
                  />{" "}
                  <PrivateRoute
                    exact
                    path="/log_books"
                    component={ListLogBook}
                  />
                  <PrivateRoute
                    exact
                    path="/audit_trail"
                    component={ListAuditTrail}
                  />
                  {/* <PrivateRoute
                    exact
                    path="/devices/:device_id/datastreams/:id/observations/graph"
                    component={Observervation}
                  />{" "} */}
                  <Route
                    exact
                    path="/database/frost"
                    component={FrostTraining}
                  />{" "}
                  <Route
                    exact
                    path="/database/grafana"
                    component={GrafanaTraining}
                  />{" "}
                  <Route
                    exact
                    path="/database/node_red"
                    component={NodeRedTraining}
                  />{" "}
                  <Route
                    exact
                    path="/database/web_app"
                    component={WebAppTraining}
                  />{" "}
                  <Route exact path="/contact" component={Contact} />{" "}
                  <Route path="*" component={NOTFOUND} />
                </Switch>
              </Router>
            </div>
          </ThemeProvider>
        </MuiThemeProvider>
      </StyledEngineProvider>
    </StylesProvider>
  );
};

AppRouter.propTypes = {
  classes: PropTypes.object.isRequired,
};

export default withStyles(styles)(AppRouter);
