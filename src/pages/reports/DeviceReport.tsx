import { useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { toast } from "react-toastify";
import ReportPage from "./ReportPage";
import {
  DATASTREAM_EXPAND,
  DatastreamInfo,
  toDatastreamInfo,
  unique,
  useFrostApi,
} from "./reportUtils";

interface Thing {
  "@iot.id": number;
  name: string;
}

const ALL_SENSORS = "all";

const DeviceReport = () => {
  const api = useFrostApi();
  const [things, setThings] = useState<Thing[]>([]);
  const [thing, setThing] = useState<Thing | null>(null);
  const [datastreams, setDatastreams] = useState<DatastreamInfo[] | null>(null);
  const [sensorId, setSensorId] = useState<string>(ALL_SENSORS);

  useEffect(() => {
    if (!api.ready) return;
    api
      .getAll("Things", { $orderby: "name asc" })
      .then(setThings)
      .catch((error) => {
        console.error(error);
        toast.error("Error getting devices");
      });
  }, [api]);

  // The sensor list comes from the selected device's datastreams, so it only
  // offers sensors this device actually uses.
  useEffect(() => {
    setDatastreams(null);
    setSensorId(ALL_SENSORS);
    if (!api.ready || !thing) return;
    let cancelled = false;
    api
      .getAll(`Things(${thing["@iot.id"]})/Datastreams`, DATASTREAM_EXPAND)
      .then((res) => {
        if (!cancelled) setDatastreams(res.map(toDatastreamInfo));
      })
      .catch((error) => {
        console.error(error);
        toast.error("Error getting the device's datastreams");
      });
    return () => {
      cancelled = true;
    };
  }, [api, thing]);

  const sensors = useMemo(() => {
    if (!datastreams) return [];
    return unique(datastreams.map((d) => d.sensor.id))
      .map((id) => {
        const own = datastreams.filter((d) => d.sensor.id === id);
        return {
          id: String(id),
          name: own[0].sensor.name,
          properties: unique(own.map((d) => d.observedProperty.name)).join(", "),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [datastreams]);

  const selectedSensor = sensors.find((s) => s.id === sensorId);

  const buildRequest = async () => {
    const t = thing!;
    const chosen = (datastreams ?? []).filter(
      (d) => sensorId === ALL_SENSORS || String(d.sensor.id) === sensorId
    );
    const device = `${t.name} (ID ${t["@iot.id"]})`;
    return {
      datastreams: chosen,
      fileLabel: selectedSensor ? `${t.name}-${selectedSensor.name}` : t.name,
      devicesRowLabel: "Device",
      devicesRowValue: selectedSensor
        ? `${device}, sensor: ${selectedSensor.name} (ID ${selectedSensor.id})`
        : device,
    };
  };

  return (
    <ReportPage
      title="Report by Device"
      description="Show or download the datastreams of one device for a time window, one table/CSV per observed property. Optionally narrow it to one of the device's sensors."
      api={api}
      canGenerate={thing !== null && datastreams !== null}
      selectionKey={`${thing?.["@iot.id"] ?? ""}|${sensorId}`}
      buildRequest={buildRequest}
    >
      <Box display="flex" flexWrap="wrap" gap={2} alignItems="center">
        <Autocomplete
          size="small"
          sx={{ width: 360 }}
          options={things}
          value={thing}
          onChange={(_, value) => setThing(value)}
          getOptionLabel={(t) => `${t.name} (ID ${t["@iot.id"]})`}
          isOptionEqualToValue={(a, b) => a["@iot.id"] === b["@iot.id"]}
          loading={!api.ready}
          renderInput={(params) => <TextField {...params} label="Device (Thing)" />}
        />

        <FormControl size="small" sx={{ width: 360 }} disabled={!datastreams || sensors.length === 0}>
          <InputLabel id="sensor-label">Sensor</InputLabel>
          <Select
            labelId="sensor-label"
            label="Sensor"
            value={sensorId}
            onChange={(e) => setSensorId(e.target.value)}
          >
            <MenuItem value={ALL_SENSORS}>All sensors</MenuItem>
            {sensors.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name} — {s.properties}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {thing && datastreams && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {datastreams.length === 0
            ? "This device has no datastreams."
            : `This device has ${datastreams.length} datastream${
                datastreams.length === 1 ? "" : "s"
              } from ${sensors.length} sensor${sensors.length === 1 ? "" : "s"}.`}
        </Typography>
      )}
    </ReportPage>
  );
};

export default DeviceReport;
