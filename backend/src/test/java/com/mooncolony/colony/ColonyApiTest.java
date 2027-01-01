package com.mooncolony.colony;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import com.mooncolony.LocalPostgres;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest
@AutoConfigureMockMvc
@Import(LocalPostgres.class)
class ColonyApiTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient jdbc;

    private String colony;

    @BeforeEach
    void newColony() throws Exception {
        String body = mvc.perform(post("/api/colonies")).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        colony = "/api/colonies/" + JsonPath.read(body, "$.id");
    }

    @Test
    void offersTheBuildingsOfThisVersion() throws Exception {
        mvc.perform(get("/api/game")).andExpect(status().isOk())
                .andExpect(jsonPath("$.buildings", hasSize(12)))
                .andExpect(jsonPath("$.buildings[1].nameSk").value("Solárna elektráreň"));
    }

    @Test
    void savesEveryChange() throws Exception {
        send(post(colony + "/buildings"), "{\"type\":\"housing_module\",\"row\":0,\"col\":1}")
                .andExpect(status().isOk());
        send(post(colony + "/buildings"), "{\"type\":\"shop\",\"row\":-2,\"col\":2}").andExpect(status().isOk());
        mvc.perform(delete(colony + "/buildings/-2/2")).andExpect(status().isOk());
        send(post(colony + "/days"), "{\"fromDay\":0}").andExpect(status().isOk());

        mvc.perform(get(colony)).andExpect(status().isOk())
                .andExpect(jsonPath("$.day").value(1))
                .andExpect(jsonPath("$.money").value(800 - 100 - 125 - 1))
                .andExpect(jsonPath("$.colonists").value(5))
                .andExpect(jsonPath("$.buildings", hasSize(2)))
                .andExpect(jsonPath("$.stats.electricity.balance").value(8))
                .andExpect(jsonPath("$.stats.income").value(0))
                .andExpect(jsonPath("$.buildings[1].home.morale").value(40))
                .andExpect(jsonPath("$.buildings[1].home.missing[0]").value("shop"))
                .andExpect(jsonPath("$.stats.homes.total").value(1))
                .andExpect(jsonPath("$.stats.expansion.ready").value(false));
    }

    @Test
    void savesAnUpgradeAndADoubleClickBuysOnlyOne() throws Exception {
        send(post(colony + "/buildings/0/0/upgrade"), "{\"fromLevel\":1}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("UPGRADE_CONDITIONS"));
        set("colonists = 15, money = 1000");
        mvc.perform(get(colony)).andExpect(jsonPath("$.buildings[0].upgrade.conditions[0].met").value(true));
        for (int i = 0; i < 2; i++) {
            send(post(colony + "/buildings/0/0/upgrade"), "{\"fromLevel\":1}").andExpect(status().isOk());
        }
        mvc.perform(get(colony))
                .andExpect(jsonPath("$.buildings[0].level").value(2))
                .andExpect(jsonPath("$.money").value(500))
                .andExpect(jsonPath("$.stats.housing").value(10));
    }

    @Test
    void savesMissionsAndPaysOnlyOnce() throws Exception {
        mvc.perform(get("/api/game")).andExpect(jsonPath("$.missions", hasSize(16)))
                .andExpect(jsonPath("$.missions[0].reward").value(150));
        mvc.perform(get(colony)).andExpect(jsonPath("$.mission.id").value("two_homes"));
        for (int col = 1; col <= 2; col++) {
            send(post(colony + "/buildings"), "{\"type\":\"housing_module\",\"row\":0,\"col\":%d}".formatted(col))
                    .andExpect(status().isOk());
        }
        for (int i = 0; i < 2; i++) {
            send(post(colony + "/days"), "{\"fromDay\":0}").andExpect(status().isOk());
        }
        mvc.perform(get(colony)).andExpect(jsonPath("$.day").value(1))
                .andExpect(jsonPath("$.missionsDone").value(1))
                .andExpect(jsonPath("$.money").value(748))
                .andExpect(jsonPath("$.mission.number").value(2));
    }

    @Test
    void anOldSavedTownIsPaidOnTheNextDay() throws Exception {
        set("money = 5000");
        String[][] town = {{"housing_module", "0", "1"}, {"shop", "0", "2"}, {"housing_module", "1", "0"},
                {"solar_plant", "-1", "0"}, {"water_pump", "-1", "1"}, {"regolith_mine", "2", "-2"}};
        for (var b : town) {
            send(post(colony + "/buildings"),
                    "{\"type\":\"%s\",\"row\":%s,\"col\":%s}".formatted((Object[]) b)).andExpect(status().isOk());
        }
        set("mission = 0, money = 0");
        send(post(colony + "/days"), "{\"fromDay\":0}").andExpect(status().isOk());
        mvc.perform(get(colony)).andExpect(jsonPath("$.missionsDone").value(4))
                .andExpect(jsonPath("$.money").value(750 + 18 - 13));
    }

    @Test
    void savesTheEmergencyDelivery() throws Exception {
        set("money = 10");
        for (int day = 0; day < 2; day++) {
            send(post(colony + "/days"), "{\"fromDay\":%d}".formatted(day)).andExpect(status().isOk());
        }
        mvc.perform(get(colony)).andExpect(jsonPath("$.emergencyUsed").value(true))
                .andExpect(jsonPath("$.money").value(310));
    }

    @Test
    void repeatingARequestForTheSameDayDoesNotSkipTime() throws Exception {
        send(post(colony + "/days"), "{\"fromDay\":0}").andExpect(jsonPath("$.day").value(1));
        send(post(colony + "/days"), "{\"fromDay\":0}").andExpect(jsonPath("$.day").value(1));
    }

    @Test
    void expandsTheDome() throws Exception {
        mvc.perform(post(colony + "/expansion")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXPANSION_NOT_READY"));

        int col = -2;
        set("money = 2000");
        for (String type : new String[] {"solar_plant", "water_pump", "housing_module", "shop"}) {
            send(post(colony + "/buildings"), "{\"type\":\"%s\",\"row\":1,\"col\":%d}".formatted(type, col++))
                    .andExpect(status().isOk());
        }
        set("money = 2600, colonists = 20, days_without_shortage = 5");

        mvc.perform(post(colony + "/expansion")).andExpect(status().isOk())
                .andExpect(jsonPath("$.grid").value(7))
                .andExpect(jsonPath("$.money").value(100))
                .andExpect(jsonPath("$.buildings[4].stars.count").value(3))
                .andExpect(jsonPath("$.stats.expansion.to").value(9));
    }

    @Test
    void explainsRefusals() throws Exception {
        send(post(colony + "/buildings"), "{\"type\":\"park\",\"row\":0,\"col\":0}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLOT_TAKEN"));
        mvc.perform(get("/api/colonies/" + UUID.randomUUID())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("COLONY_NOT_FOUND"));
    }

    @Test
    void tellsHowFarBuildingsReach() throws Exception {
        mvc.perform(get("/api/game")).andExpect(status().isOk())
                .andExpect(jsonPath("$.reach.shop[0]", hasSize(4)))
                .andExpect(jsonPath("$.reach.regolith_mine[2]", hasSize(24)))
                .andExpect(jsonPath("$.reach.housing_module").doesNotExist());
    }

    @Test
    void showsWhereABuildingMayStandAndWhatItWouldDo() throws Exception {
        mvc.perform(get(colony + "/plots/regolith_mine")).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(25)))
                .andExpect(jsonPath("$[0].effect.income").value(12))
                .andExpect(jsonPath("$[6].refusal").value("TOO_CLOSE"))
                .andExpect(jsonPath("$[6].tooCloseTo").value("city_hall"));
    }

    private void set(String values) {
        jdbc.sql("UPDATE colony SET " + values + " WHERE id = ?::uuid")
                .param(colony.substring(colony.lastIndexOf('/') + 1)).update();
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String json)
            throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(json));
    }
}
