const companiesRoutes = require('./companiesRoutes');
const companiesService = require('./companiesService');
const companiesRepository = require('./companiesRepository');
const companiesController = require('./companiesController');

module.exports = {
  routes: companiesRoutes,
  service: companiesService,
  repository: companiesRepository,
  controller: companiesController,
};
