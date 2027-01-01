package com.mooncolony;

import java.io.IOException;
import java.nio.file.Path;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import org.springframework.boot.SpringApplication;

/** Runs the game with its own Postgres, which keeps saved games in {@code backend/.local-db}. */
public class PlayLocally {

    public static void main(String[] args) throws IOException {
        var postgres = EmbeddedPostgres.builder()
                .setDataDirectory(Path.of(".local-db"))
                .setCleanDataDirectory(false)
                .start();
        System.setProperty("spring.datasource.url", postgres.getJdbcUrl("postgres", "postgres"));
        SpringApplication.run(MoonColonyApplication.class, args);
    }
}
