package com.mooncolony.colony;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.mooncolony.rules.Colony;
import com.mooncolony.rules.Colony.PlacedBuilding;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class ColonyRepository {

    private final JdbcClient jdbc;

    ColonyRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Colony> find(UUID id) {
        return load(id, "");
    }

    /** Locks the colony until the transaction ends, so two requests cannot spend the same money. */
    Optional<Colony> findForUpdate(UUID id) {
        return load(id, " FOR UPDATE");
    }

    private Optional<Colony> load(UUID id, String lock) {
        return jdbc.sql("""
                        SELECT day, money, colonists, grid, shortage_penalty, days_without_shortage, mission,
                            emergency_used, exam_days, finished_day, finish_seen
                        FROM colony WHERE id = :id""" + lock)
                .param("id", id)
                .query((rs, n) -> new Colony(id, rs.getInt("day"), rs.getDouble("money"), rs.getInt("colonists"),
                        rs.getInt("grid"), rs.getDouble("shortage_penalty"), rs.getInt("days_without_shortage"),
                        rs.getInt("mission"), rs.getBoolean("emergency_used"), rs.getInt("exam_days"),
                        rs.getObject("finished_day", Integer.class), rs.getBoolean("finish_seen"), List.of()))
                .optional()
                .map(c -> c.withBuildings(buildings(id)));
    }

    private List<PlacedBuilding> buildings(UUID id) {
        return jdbc.sql("""
                        SELECT type, plot_row, plot_col, level FROM placed_building
                        WHERE colony_id = :id ORDER BY plot_row, plot_col""")
                .param("id", id)
                .query((rs, n) -> new PlacedBuilding(rs.getString("type"), rs.getInt("plot_row"),
                        rs.getInt("plot_col"), rs.getInt("level")))
                .list();
    }

    void insert(Colony colony) {
        jdbc.sql("""
                        INSERT INTO colony (id, day, money, colonists, grid, shortage_penalty, days_without_shortage,
                            mission, emergency_used)
                        VALUES (:id, :day, :money, :colonists, :grid, :penalty, :calmDays, :mission, :emergencyUsed)""")
                .param("id", colony.id())
                .param("day", colony.day())
                .param("money", colony.money())
                .param("colonists", colony.colonists())
                .param("grid", colony.grid())
                .param("penalty", colony.shortagePenalty())
                .param("calmDays", colony.daysWithoutShortage())
                .param("mission", colony.mission())
                .param("emergencyUsed", colony.emergencyUsed())
                .update();
        colony.buildings().forEach(b -> insertBuilding(colony.id(), b));
    }

    /** Saves a change; only the plots that differ are written. */
    void update(Colony before, Colony after) {
        jdbc.sql("""
                        UPDATE colony SET day = :day, money = :money, colonists = :colonists, grid = :grid,
                            shortage_penalty = :penalty, days_without_shortage = :calmDays, mission = :mission,
                            emergency_used = :emergencyUsed, exam_days = :examDays, finished_day = :finishedDay,
                            finish_seen = :finishSeen, updated_at = now()
                        WHERE id = :id""")
                .param("id", after.id())
                .param("day", after.day())
                .param("money", after.money())
                .param("colonists", after.colonists())
                .param("grid", after.grid())
                .param("penalty", after.shortagePenalty())
                .param("calmDays", after.daysWithoutShortage())
                .param("mission", after.mission())
                .param("emergencyUsed", after.emergencyUsed())
                .param("examDays", after.examDays())
                .param("finishedDay", after.finishedDay())
                .param("finishSeen", after.finishSeen())
                .update();
        before.buildings().stream().filter(b -> !after.buildings().contains(b))
                .forEach(b -> deleteBuilding(after.id(), b));
        after.buildings().stream().filter(b -> !before.buildings().contains(b))
                .forEach(b -> insertBuilding(after.id(), b));
    }

    private void insertBuilding(UUID id, PlacedBuilding b) {
        jdbc.sql("""
                        INSERT INTO placed_building (colony_id, plot_row, plot_col, type, level)
                        VALUES (:id, :row, :col, :type, :level)""")
                .param("id", id).param("row", b.row()).param("col", b.col()).param("type", b.type())
                .param("level", b.level())
                .update();
    }

    private void deleteBuilding(UUID id, PlacedBuilding b) {
        jdbc.sql("DELETE FROM placed_building WHERE colony_id = :id AND plot_row = :row AND plot_col = :col")
                .param("id", id).param("row", b.row()).param("col", b.col())
                .update();
    }
}
