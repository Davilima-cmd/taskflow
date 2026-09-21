const DashboardService = require("./service");

class DashboardController {
  async kpis(req, res) {
    try {
      return res.json(await DashboardService.kpis(req.user));
    } catch (error) {
      console.error("? [DashboardController.kpis]:", error);
      return res.status(500).json({ error: "Erro ao calcular m?tricas do dashboard." });
    }
  }

  async recent(req, res) {
    try {
      return res.json(await DashboardService.recentSales(req.user, req.query.limit));
    } catch (error) {
      console.error("? [DashboardController.recent]:", error);
      return res.status(500).json({ error: "Erro ao buscar vendas recentes." });
    }
  }
}
module.exports = new DashboardController();
