const express = require('express');
const app = express();
const bodyParser = require('body-parser');
const morgan = require('morgan');

const storage = require('./includes/storage');
const Inventory = require('./includes/inventory');
const Defaults = require('./includes/defaults')

const SERVER_PORT = 9880;

// cleanup headers
app.set('etag', false);
app.disable('x-powered-by');

// If we're behind a reverse proxy (nginx), trust X-Forwarded-* headers
app.set('trust proxy', true);

// Access logs
app.use(morgan(process.env.LOG_FORMAT || 'combined'));

// make accessible via app
app.set('storage', storage);

// parse application/x-www-form-urlencoded
app.use(bodyParser.urlencoded({ extended: false }));

// parse application/json
app.use(bodyParser.json({ type: 'application/json' }));

// parse application/vnd.api+json as json
app.use(bodyParser.json({ type: 'application/vnd.api+json' }));

// routes

// Healthcheck: verifies process is alive + DB connectivity
app.get('/health', async function(req, res){
  const dbOk = await storage.pingDb();
  if (!dbOk) {
    res.status(503).json({ ok: false, db: false });
    return;
  }
  res.status(200).json({ ok: true, db: true });
});

app.post('/GC/Authenticate', async function(req, res, next){
  if (!req.body || !req.body["SteamAuthTicket"]) {
    res.sendStatus(403)

    return;
  }

  let ticket = req.body["SteamAuthTicket"];
  let data = Buffer.from(ticket, "hex");
  let type = data.readInt32LE(0);

  let id = 0;
  let name = "SSE";

  if (type == 20) {
    id = data.readBigUInt64LE(0xC);
    let profile = await storage.getProfile(id.toString());

    if (profile) {
      name = profile.name;
    }
  } else if (type == 1431127368) {
    id = data.readBigUInt64LE(0x10);

    storage.setProfile(id.toString(), 'SSE');
  }

  res.status(200).json({
    "UberId": id.toString(),
    "UberIdString": id.toString(),
    "UberName": name,
    "DisplayName": name,
    "TitleDisplayName": name,
    "SessionTicket": id.toString()
  });
});

app.get('/GC/UserInfo', async function(req, res, next){
  if (!['x-authorization']) {
    res.sendStatus(403);
    return;
  }

  let id = req.headers['x-authorization'];
  let name = await storage.getDisplayName(id);

  res.status(200).json({
    "Created": "2000-01-01.00:00:00",
    "DisplayName": name,
    "SteamCountry": "US",
    "SteamCurrency": "USD",
    "UberId": 1,
    "UberIdString": "1",
    "UberName": name,
    "UserTitleData": {
        "Created": "2000-01-01.00:00:00",
        "DisplayName": name,
        "FirstLogin": "2000-01-01.00:00:00",
        "LastLogin": "2000-01-01.00:00:00",
        "TitleId": 3,
        "UberId": 1,
        "VirtualCurrency": {
            "BC": 999999,
            "DN": 999999,
            "LC": 999999
        }
    }
  });
});

app.post('/GameClient/UpdateUserTitleDisplayName', function(req, res, next){
  if (!['x-authorization']) {
    res.sendStatus(403);
    return;
  }

  let id = req.headers['x-authorization'];
  let name = req.body['DisplayName'];

  storage.updateDisplayName(id, name);

  res.json({
    DisplayName: name,
    Result: "ok",
    "VirtualCurrency": {
            "BC": 999999,
            "DN": 999999,
            "LC": 999999
    } 
  });
});

app.get('/GC/UserInventory', function(req, res, next){
  res.status(200).json({
    "Inventory": Inventory.getInventory(),
    "UberId": "1",
    "VirtualCurrency": {
        "BC": 999999,
        "DN": 999999,
        "LC": 999999
    }
  });
});

app.get('/GameClient/Info', function(req, res, next){
  res.status(200).json({
    "ServiceInfo": {
        "Configuration": "Production",
        "FacebookCanvasUrl": "http://apps.facebook.com/ubernet/",
        "LobbyServer": "xmpp.uberent.com",
        "ServiceName": "UberNet",
        "Version": 71710
    }
  });
});

app.get('/GameClient/GetTitleData', function(req, res, next){
  res.status(200).json({
    "Data": {
        "CurrentBuild": "485174"
    },
    "TitleId": 3
  });
});

app.get('/GameClient/PurchasableItems', function(req, res, next){
  res.status(200).json({
    "Catalog": Inventory.getCatalog() 
  });
});

app.get('/GameClient/UserCustomDataKeys', function(req, res, next){
  res.status(200).json({
    "Keys": [
        "Arsenal",
        "Arsenal:V4.54",
        "ChallengesUnsecure:V4.54",
        "ClosetOutFits:V4.29",
        "ClosetOutFits:V4.48",
        "Loadout",
        "Loadout:V4.35",
        "Loadout:V4.54",
        "TEMP_CraftParts",
        "UserSettings",
        "UserSettings:V4.29",
        "UserSettings:V4.48"
    ]
  });
});

app.get('/GameClient/UserCustomDataReadOnlyKeys', function(req, res, next){
  res.status(200).json({
    "Keys": [
        "Challenges:V4.54",
        "SecureStats:V4.54",
        "WeaponTechTree:V1.62",
        "WebProfile"
    ]
  });
});

app.post('/GameClient/UserCustomData', function(req, res, next){
  if (!['x-authorization']) {
    res.sendStatus(403);
    return;
  }

  let id = req.headers['x-authorization'];
  let data = req.body['Data'];

  for (let key of Object.keys(data)) {
    storage.writeUserData(id, key, JSON.stringify(data[key]));
  }

  res.status(200).json({});
});

app.get('/GameClient/UserCustomData', async function(req, res, next){
  if (!req.headers['x-authorization']) {
    res.sendStatus(403);

    return;
  }

  let id = req.headers['x-authorization'];
  let keys = req.query['Keys'];
  let data = {};

  for (let key of keys) {
    let value = await storage.getUserData(id, key);

    if (value) {
      data[key] = value;
    } else {
      data[key] = Defaults[key];
    }
  }

  res.json({
    Data: data
  });
});

app.post('/GameClient/UserCustomDataReadOnly', function(req, res, next){
  res.status(200).json({});
});

app.get('/GameClient/UserCustomDataReadOnly', function(req, res, next){
  if (!req.headers['x-authorization']) {
    res.sendStatus(403);

    return;
  }

  let id = req.headers['x-authorization'];
  let keys = req.query['Keys'];
  let data = {};

  for (let key of keys) {
    data[key] = Defaults[key];
  }

  res.json({
    Data: data
  });
});

app.get('/GameClient/RankedStats', function(req, res, next){
  res.status(200).json({
    Constants: {
      ProvisionalPeriod: 10000
    },
    Results:[
      {
        'Playlist':2889139779,
        'Stats':{
          'Games': 0,
          'Wins': 0,
          'Losses': 0,
          'Draws': 0,
          'PLosses': 0,
          'LLosses': 0,
          'Matches': []
        },
        'Rank':{
          'Bracket':0,
          'Division':0,
          'Progress':0
        }
      }
    ]
  });
});

app.get('/GameClient/GetNews', function(req, res, next){
  res.status(200).json({
    "News": [
        {
            "HtmlBody": "<div>Welcome to Loadout Reloaded.</div>",
            "Timestamp": "2021-01-01.00:00:00",
            "Title": "Loadout Reloaded"
        }
    ]
  });
});

app.get('/GameClient/GetUberFriendsList', function(req, res, next){
  res.status(200).json({
    'Friends':[]
  });
});

app.get('/GameAcquisition/GetGameServerRegions', function(req, res, next){
  res.status(200).json({
    "Regions": [
        {
            "Available": true,
            "GameCount": 10,
            "GameModes": [
                {
                    "GameCount": 10,
                    "GameMode": "3500693393",
                    "GamePlayersCount": 100
                }
            ],
            "GamePlayersCount": 100,
            "Name": "USCentral",
            "PingUrl": "http://127.0.0.1",
            "Region": 1
        }
    ]
  });
});


app.get('/GameAcquisition/GetRegionPlaylists', function(req, res, next){
  res.status(200).json({
    "Playlists": [
        {
            "GameCount": 10,
            "GamePlayersCount": 100,
            "PlaylistId": "3500693393"
        },
        {
            "GameCount": 10,
            "GamePlayersCount": 100,
            "PlaylistId": "1336361262"
        }
    ]
  });
});

app.post('/GameAcquisition/Matchmake', function(req, res, next){
  res.status(201).json({
    "Status":301,"PollWaitTimeMS":5000,"RequestID":"1526884093577000"
  });
});

app.post('/UES/StartSession', function(req, res, next){
  res.status(200).json({
    SessionId: '1'
  });
});

app.post('/UES/SessionEvent', function(req, res, next){
  res.status(200).json({
  });
});

app.post('/UES/Heartbeat', function(req, res, next){
  res.status(200).json({
  });
});

app.post('/UES/EndSession', function(req, res, next){
  res.status(200).json({
  });
});

// catch anything not yet processed
app.all('*', function(req, res, next){
  var ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;
  console.log(ip,'404:',req.method, req.url, JSON.stringify(req.headers));
  console.log(req.body)
  console.log('\n');

  res.status(200).json({
  });
});

app.listen(SERVER_PORT);
