const fs = require('fs');
const path = require('path');
const request = require('request-promise-native');
const mysql = require('mysql');
const util = require('util');

// Configuration via environment variables (works well in Docker)
//
// Required for real Steam lookups:
//   STEAM_API_KEY
//
// MySQL connection:
//   DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
//
// Defaults are provided for local/dev usage.
const apiKey = process.env.STEAM_API_KEY || 'XXXXXX';

const sqlconfig = {
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 3306,
  user: process.env.DB_USER || "loadout",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "loadout",
  connectionLimit: 10,
  charset: 'utf8mb4',
  waitForConnections: true,
  multipleStatements: true,
  supportBigNumbers: true,
  bigNumberStrings: true
};

const sqlpool = mysql.createPool(sqlconfig);

// wrap MySQL query around promise to allow async/await
const sqlquery = util.promisify(sqlpool.query).bind(sqlpool);

// Simple connectivity check (used by /health)
async function pingDb() {
  try {
    await sqlquery('SELECT 1 AS ok');
    return true;
  } catch (err) {
    console.log(err);
    return false;
  }
}

// Request Steam Profile
async function requestProfiles(steamid) {
  let endpoint = 'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/';

  try {
    let profiles = await request(endpoint, {qs:{'key':apiKey, 'steamids':steamid}, json: true });

    return profiles.response.players[0];
  } catch (err) {
    return null;
  }
}

// Get steam profile via cache
async function getProfile(id) {
  let query = 'SELECT steam_id as steamid, name, avatar FROM users where steam_id=?';
  let profile = await sqlquery(query, id).then(rows => {
    if (rows.length>0) {
      return rows[0];
    } else {
      return null;
    }
  }).catch((err) => {
    console.log(err);

    return null;
  });

  if (profile != null) {
    return profile;
  }

  profile = await requestProfiles(id);

  if (profile != null) {
    sqlquery("INSERT IGNORE INTO users (steam_id, name, avatar) VALUES (?);", [[id, profile['name'], profile['avatar']]]).catch((err) => {
      console.log(err);
    });
  }

  return profile;
}

async function setProfile(id, name) {
  let query = "INSERT IGNORE INTO users (steam_id, name, avatar) VALUES (?);"

  await sqlquery(query, [[id, name, '']]).catch((err) => {
    console.log(err);
  });
}

async function getUserData(id, key) {
  let query = "SELECT data FROM data WHERE `steam_id`=? AND `key` = ?";

  return sqlquery(query, [id, key]).then(rows => {
    if (rows.length >0) {
      data = JSON.parse(rows[0].data);
    }
  }).catch((err) => {
    console.log(err);
    
    return null;
  });

  return data;
}

async function writeUserData(id, key, data) {
 let query = "REPLACE INTO data (`steam_id`, `key`, `data`) VALUES (?);";

 await sqlquery(query, [[id, key, data]]).catch((err) => {
    console.log(err);
  });
}

async function getDisplayName(id) {
  let query = "SELECT `name` from `users` WHERE `steam_id`=?";

  return sqlquery(query, [id]).then(row => {
    if (row.length>0) {
      return row[0]['name'];
    } else {
      return "DummyUser";
    }
  }).catch((err) => {
    console.log(err);
    return "DummyUser";
  });
}

async function updateDisplayName(id, name) {
  let query = "UPDATE `users` SET `name`=? WHERE `steam_id`=?";

  await sqlquery(query, [name, id]).catch((err) => {
    console.log(err);
  });
}

module.exports = {
  getProfile: getProfile,
  setProfile: setProfile,
  getUserData: getUserData,
  writeUserData: writeUserData,
  getDisplayName: getDisplayName,
  updateDisplayName: updateDisplayName,
  pingDb: pingDb
};
