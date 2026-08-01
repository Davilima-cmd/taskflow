const companiesRoutes = require('./companiesRoutes');
const companiesService = require('./companiesService');
const companiesRepository = require('./companiesRepository');

module.exports = {
  routes: companiesRoutes,
  service: companiesService,
  repository: companiesRepository,
};
